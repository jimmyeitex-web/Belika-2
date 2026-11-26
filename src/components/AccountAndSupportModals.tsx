import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  LogOut,
  PackageSearch,
  Phone,
  Search,
  Send,
  X,
} from 'lucide-react';
import {
  AuthUser,
  BranchInfo,
  COPY,
  Department,
  Language,
  OrderStatus,
  Product,
  StoreOrder,
  SupportMessage,
} from '../data/belikaCatalog';

function resolveOrderItemMeta(
  item: StoreOrder['items'][number] & { productName?: string; unitPrice?: number },
  products: Product[],
) {
  const prod = products.find((p) => p.id === item.productId);
  const name = prod?.name || item.productName || item.productId;
  const unitPrice = prod?.price ?? item.unitPrice ?? 0;
  return { name, unitPrice };
}

function formatOrderReceiptText(order: StoreOrder, products: Product[] = []): string {
  const lines = order.items
    .map((item) => {
      const { name, unitPrice } = resolveOrderItemMeta(item, products);
      return unitPrice > 0
        ? `• ${name} (${item.size} · ${item.color}) × ${item.quantity} — ETB ${(unitPrice * item.quantity).toLocaleString('en-US')}`
        : `• ${name} (${item.size} · ${item.color}) × ${item.quantity}`;
    })
    .join('\n');
  const locationLine =
    order.fulfillment === 'pickup'
      ? 'Fulfillment: Store Pickup'
      : `Delivery: ${order.deliveryProvider ? `${order.deliveryProvider.toUpperCase()} · ` : ''}${order.deliveryCity ? `${order.deliveryCity}${order.deliverySubcity ? ` (${order.deliverySubcity})` : ''} · ` : ''}${order.deliveryAddress || ''}`;
  const paymentLine = order.paymentMethod
    ? `Payment: ${order.paymentMethod.toUpperCase()}${order.paymentReference ? ` (Ref: ${order.paymentReference})` : ''}`
    : '';
  return [
    `Belika Online Store — Order ${order.id}`,
    `Customer: ${order.customerName} (${order.customerPhone})`,
    locationLine,
    paymentLine,
    '',
    lines,
    '',
    `Total: ETB ${order.total.toLocaleString('en-US')}`,
  ]
    .filter(Boolean)
    .join('\n');
}

interface TrackingReceiptModalProps {
  order: StoreOrder | null;
  language: Language;
  products?: Product[];
  telegramUrl?: string;
  onClose: () => void;
  onMessageSupport: (orderId: string) => void;
  onToast?: (msg: string) => void;
  orderStatusLabel: (status: OrderStatus) => string;
  renderOrderStepper: (status: OrderStatus) => React.ReactNode;
}

export function TrackingReceiptModal({
  order,
  language,
  products = [],
  telegramUrl,
  onClose,
  onMessageSupport,
  onToast,
  orderStatusLabel,
  renderOrderStepper,
}: TrackingReceiptModalProps) {
  const [copiedReceipt, setCopiedReceipt] = useState(false);

  if (!order) return null;
  const t = COPY[language];

  const handleCopyReceipt = async (fromTelegramAction = false) => {
    try {
      await navigator.clipboard.writeText(formatOrderReceiptText(order, products));
      setCopiedReceipt(true);
      window.setTimeout(() => setCopiedReceipt(false), 2000);
      onToast?.(
        fromTelegramAction
          ? language === 'en'
            ? 'Receipt copied! Paste it into Belika Telegram.'
            : 'ደረሰኙ ተቀድቷል! በበሊካ ቴሌግራም ላይ ይለጥፉት።'
          : language === 'en'
            ? 'Order receipt copied'
            : 'የትዕዛዝ ደረሰኝ ተቀድቷል',
      );
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[92vh] w-full max-w-md overflow-y-auto border border-[#E6E6E2] bg-white p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center bg-[#F2FAF5] text-[#1F5E3B]">
              <Check className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-mono text-lg font-bold text-[#111111] tabular-nums">
                {order.id}
              </h3>
              <p className="text-xs text-[#666664]">{orderStatusLabel(order.status)}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close receipt"
            className="flex h-9 w-9 items-center justify-center border border-[#DCDCD7] bg-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {renderOrderStepper(order.status)}

        <div className="mt-4 space-y-2 border border-[#E6E6E2] bg-[#F7F7F5] p-4 text-xs">
          <p className="font-semibold text-[#111111]">
            {order.customerName} · {order.customerPhone}
          </p>
          <p className="text-[#5E5E5B]">
            {order.fulfillment === 'pickup'
              ? t.pickup
              : `${order.deliveryProvider ? `${order.deliveryProvider.toUpperCase()} · ` : ''}${order.deliveryCity ? `${order.deliveryCity}${order.deliverySubcity ? ` (${order.deliverySubcity})` : ''} · ` : ''}${order.deliveryAddress}`}
          </p>
          {order.paymentMethod && (
            <p className="text-[#111111]">
              Payment: {order.paymentMethod.toUpperCase()}
              {order.paymentReference ? ` (${order.paymentReference})` : ''}
            </p>
          )}
          {order.paymentProofImage && (
            <div className="pt-1">
              <img
                src={order.paymentProofImage}
                alt="Payment screenshot"
                className="h-24 w-auto border border-[#E6E6E2] object-contain"
              />
            </div>
          )}
          <div className="flex justify-between border-t border-[#E6E6E2] pt-2 text-sm font-bold text-[#111111] tabular-nums">
            <span>{t.total}</span>
            <span>ETB {order.total.toLocaleString('en-US')}</span>
          </div>
        </div>

        <div className="mt-3 flex gap-2">
          <a
            href={telegramUrl || 'https://t.me/a_z0blc'}
            target="_blank"
            rel="noreferrer"
            onClick={() => {
              void handleCopyReceipt(true);
            }}
            className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 bg-[#111111] px-3 text-xs font-semibold text-white transition hover:bg-[#C83228]"
          >
            <Send className="h-3.5 w-3.5" />
            <span>
              {language === 'en' ? 'Send Receipt on Telegram' : 'ደረሰኝ በቴሌግራም ላክ'}
            </span>
          </a>
          <button
            type="button"
            onClick={() => void handleCopyReceipt(false)}
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 border border-[#DCDCD7] bg-white px-3 text-xs font-semibold text-[#111111] hover:border-[#111111]"
          >
            {copiedReceipt ? (
              <Check className="h-3.5 w-3.5 text-[#1F5E3B]" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            <span>
              {copiedReceipt
                ? language === 'en'
                  ? 'Copied'
                  : 'ተቀድቷል'
                : language === 'en'
                  ? 'Copy'
                  : 'ቅዳ'}
            </span>
          </button>
        </div>

        <div className="mt-2.5 flex gap-2">
          <button
            type="button"
            onClick={() => onMessageSupport(order.id)}
            className="min-h-[40px] flex-1 border border-[#DCDCD7] bg-white px-3 text-xs font-semibold text-[#111111] hover:border-[#111111]"
          >
            {language === 'en' ? 'Message Support' : 'ድጋፍ ጠይቅ'}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] flex-1 border border-[#111111] bg-white text-xs font-semibold text-[#111111] hover:bg-[#F7F7F5]"
          >
            {language === 'en' ? 'Done' : 'ጨርስ'}
          </button>
        </div>
      </div>
    </div>
  );
}

interface AuthAccountModalProps {
  open: boolean;
  language: Language;
  logoSrc: string;
  currentUser: AuthUser | null;
  isStaffUser: boolean;
  authMode: 'signin' | 'signup' | 'claim-owner';
  authStatus: { hasOwner: boolean; passcodeRequired: boolean };
  authName: string;
  authIdentifier: string;
  authPassword: string;
  authConfirmPassword?: string;
  authPasscode: string;
  authLoading: boolean;
  authError: string | null;
  ordersCount: number;
  favoritesCount: number;
  onClose: () => void;
  onSetAuthMode: (mode: 'signin' | 'signup' | 'claim-owner') => void;
  onSetAuthName: (val: string) => void;
  onSetAuthIdentifier: (val: string) => void;
  onSetAuthPassword: (val: string) => void;
  onSetAuthConfirmPassword?: (val: string) => void;
  onSetAuthPasscode: (val: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  onSignOut: () => void;
  onGoToStaff: () => void;
  onGoToOrders: () => void;
  onGoToWishlist: () => void;
  onOpenTrackOrder?: () => void;
}

export function AuthAccountModal({
  open,
  language,
  logoSrc,
  currentUser,
  isStaffUser,
  authMode,
  authStatus,
  authName,
  authIdentifier,
  authPassword,
  authConfirmPassword,
  authPasscode,
  authLoading,
  authError,
  ordersCount,
  favoritesCount,
  onClose,
  onSetAuthMode,
  onSetAuthName,
  onSetAuthIdentifier,
  onSetAuthPassword,
  onSetAuthConfirmPassword,
  onSetAuthPasscode,
  onSubmit,
  onSignOut,
  onGoToStaff,
  onGoToOrders,
  onGoToWishlist,
  onOpenTrackOrder,
}: AuthAccountModalProps) {
  if (!open) return null;
  const t = COPY[language];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md border border-[#E6E6E2] bg-white p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <img src={logoSrc} alt="Belika" className="h-8 w-auto object-contain" />
            <div>
              <h3 className="font-display text-lg font-bold text-[#111111]">
                {currentUser
                  ? language === 'en'
                    ? 'Your Belika Account'
                    : 'የበሊካ መለያዎ'
                  : authMode === 'signup'
                    ? language === 'en'
                      ? 'Create Customer Account'
                      : 'የደንበኛ መለያ ይፍጠሩ'
                    : authMode === 'claim-owner'
                      ? language === 'en'
                        ? 'Setup Store Owner Account'
                        : 'የባለቤት መለያ አዘጋጅ'
                      : language === 'en'
                        ? 'Sign In'
                        : 'ወደ መለያ ይግቡ'}
              </h3>
              <p className="text-[11px] text-[#666664]">
                {language === 'en'
                  ? 'Customers & Belika Staff use the same sign-in'
                  : 'ደንበኞች እና የበሊካ ሰራተኞች በአንድ መለያ ይገባሉ'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close account dialog"
            className="flex h-9 w-9 items-center justify-center border border-[#DCDCD7] bg-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {currentUser ? (
          <div className="mt-5 space-y-4">
            <div className="border border-[#E6E6E2] bg-[#F7F7F5] p-4 text-xs">
              <p className="text-base font-bold text-[#111111]">{currentUser.name}</p>
              <p className="mt-0.5 text-[#5E5E5B]">{currentUser.identifier}</p>
              <p className="mt-2 inline-block bg-[#111111] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white">
                {currentUser.role === 'owner' ? 'Owner Admin' : currentUser.role}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <button
                type="button"
                onClick={onGoToOrders}
                className="border border-[#E6E6E2] bg-white p-3 text-left hover:border-[#111111]"
              >
                <p className="text-[11px] text-[#666664]">{t.myOrders}</p>
                <p className="mt-1 text-lg font-bold text-[#111111] tabular-nums">{ordersCount}</p>
              </button>
              <button
                type="button"
                onClick={onGoToWishlist}
                className="border border-[#E6E6E2] bg-white p-3 text-left hover:border-[#111111]"
              >
                <p className="text-[11px] text-[#666664]">{t.wishlist}</p>
                <p className="mt-1 text-lg font-bold text-[#111111] tabular-nums">
                  {favoritesCount}
                </p>
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              {isStaffUser && (
                <button
                  type="button"
                  onClick={onGoToStaff}
                  className="min-h-[42px] flex-1 bg-[#111111] text-xs font-semibold text-white hover:bg-[#C83228]"
                >
                  {t.staff}
                </button>
              )}
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 border border-[#F2C6C2] bg-[#FDF2F2] text-xs font-semibold text-[#C83228]"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>{language === 'en' ? 'Sign Out' : 'ውጣ'}</span>
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="mt-4 space-y-3">
            <div className="flex border border-[#E6E6E2] bg-[#F7F7F5] p-1">
              <button
                type="button"
                onClick={() => onSetAuthMode('signin')}
                className={`flex-1 py-1.5 text-xs font-semibold ${
                  authMode === 'signin' ? 'bg-[#111111] text-white' : 'text-[#5E5E5B]'
                }`}
              >
                {language === 'en' ? 'Sign In' : 'ግባ'}
              </button>
              <button
                type="button"
                onClick={() => onSetAuthMode('signup')}
                className={`flex-1 py-1.5 text-xs font-semibold ${
                  authMode === 'signup' ? 'bg-[#111111] text-white' : 'text-[#5E5E5B]'
                }`}
              >
                {language === 'en' ? 'Sign Up' : 'ተመዝገብ'}
              </button>
              {!authStatus.hasOwner && (
                <button
                  type="button"
                  onClick={() => onSetAuthMode('claim-owner')}
                  className={`flex-1 py-1.5 text-xs font-semibold ${
                    authMode === 'claim-owner' ? 'bg-[#C83228] text-white' : 'text-[#C83228]'
                  }`}
                >
                  Owner Setup
                </button>
              )}
            </div>

            {(authMode === 'signup' || authMode === 'claim-owner') && (
              <input
                value={authName}
                onChange={(e) => onSetAuthName(e.target.value)}
                placeholder={language === 'en' ? 'Full Name' : 'ሙሉ ስም'}
                className="min-h-[42px] w-full border border-[#DCDCD7] bg-[#F7F7F5] px-3.5 text-sm focus:border-[#111111] focus:bg-white focus:outline-none"
              />
            )}
            <input
              value={authIdentifier}
              onChange={(e) => onSetAuthIdentifier(e.target.value)}
              placeholder={
                language === 'en'
                  ? 'Phone number (09...) or Email'
                  : 'ስልክ ቁጥር (09...) ወይም ኢሜይል'
              }
              className="min-h-[42px] w-full border border-[#DCDCD7] bg-[#F7F7F5] px-3.5 text-sm focus:border-[#111111] focus:bg-white focus:outline-none"
            />
            <input
              type="password"
              value={authPassword}
              onChange={(e) => onSetAuthPassword(e.target.value)}
              placeholder={language === 'en' ? 'Password / Merchant PIN' : 'የይለፍ ቃል / ፒን'}
              className="min-h-[42px] w-full border border-[#DCDCD7] bg-[#F7F7F5] px-3.5 text-sm focus:border-[#111111] focus:bg-white focus:outline-none"
            />
            {authMode === 'signup' && (
              <input
                type="password"
                value={authConfirmPassword}
                onChange={(e) => onSetAuthConfirmPassword?.(e.target.value)}
                placeholder={language === 'en' ? 'Confirm Password' : 'የይለፍ ቃል ያረጋግጡ'}
                className="min-h-[42px] w-full border border-[#DCDCD7] bg-[#F7F7F5] px-3.5 text-sm focus:border-[#111111] focus:bg-white focus:outline-none"
              />
            )}
            {authMode === 'claim-owner' && authStatus.passcodeRequired && (
              <input
                type="password"
                value={authPasscode}
                onChange={(e) => onSetAuthPasscode(e.target.value)}
                placeholder="Admin setup passcode"
                className="min-h-[42px] w-full border border-[#DCDCD7] bg-[#F7F7F5] px-3.5 text-sm"
              />
            )}
            {authError && (
              <p className="border border-[#F2C6C2] bg-[#FDF2F2] px-3 py-2 text-xs font-semibold text-[#C83228]">
                {authError}
              </p>
            )}
            <button
              type="submit"
              disabled={authLoading}
              className="min-h-[44px] w-full bg-[#111111] text-sm font-semibold text-white hover:bg-[#C83228] disabled:opacity-60"
            >
              {authLoading
                ? 'Please wait…'
                : authMode === 'signup'
                  ? language === 'en'
                    ? 'Create Account'
                    : 'መለያ ፍጠር'
                  : authMode === 'claim-owner'
                    ? 'Activate Owner Admin'
                    : language === 'en'
                      ? 'Sign In'
                      : 'ግባ'}
            </button>
          </form>
        )}

        {onOpenTrackOrder && (
          <div className="mt-4 border-t border-[#E6E6E2] pt-3">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenTrackOrder();
              }}
              className="inline-flex w-full items-center justify-center gap-1.5 border border-[#DCDCD7] bg-[#F7F7F5] py-2.5 text-xs font-semibold text-[#111111] transition hover:border-[#111111]"
            >
              <PackageSearch className="h-3.5 w-3.5 text-[#C83228]" />
              <span>
                {language === 'en' ? 'Track an Order (Order ID + Phone)' : 'ትዕዛዝ ተከታተል'}
              </span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

interface SupportModalProps {
  open: boolean;
  language: Language;
  activeBranchInfo: BranchInfo;
  supportDepartment: Department;
  supportContact: string;
  supportTopic: string;
  supportBody: string;
  supportSending: boolean;
  supportMessages: SupportMessage[];
  onClose: () => void;
  onSetDepartment: (d: Department) => void;
  onSetContact: (v: string) => void;
  onSetTopic: (v: string) => void;
  onSetBody: (v: string) => void;
  onSubmit: (e: React.FormEvent) => void;
}

export function SupportModal({
  open,
  language,
  activeBranchInfo,
  supportDepartment,
  supportContact,
  supportTopic,
  supportBody,
  supportSending,
  supportMessages,
  onClose,
  onSetDepartment,
  onSetContact,
  onSetTopic,
  onSetBody,
  onSubmit,
}: SupportModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90vh] w-full max-w-md overflow-y-auto border border-[#E6E6E2] bg-white p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between">
          <div>
            <h3 className="font-display text-xl font-bold text-[#111111]">
              {language === 'en' ? 'Belika Customer Support' : 'የበሊካ የደንበኛ ድጋፍ'}
            </h3>
            <p className="text-xs text-[#666664]">
              {language === 'en'
                ? 'Payment verification, delivery updates, or sizing help'
                : 'ስለ ክፍያ፣ ማድረስ ወይም መጠን እርዳታ'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close support"
            className="flex h-9 w-9 items-center justify-center border border-[#DCDCD7] bg-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <a
            href={`tel:${activeBranchInfo.supportPhone}`}
            className="inline-flex flex-1 items-center justify-center gap-1.5 bg-[#111111] py-2.5 text-xs font-semibold text-white"
          >
            <Phone className="h-3.5 w-3.5" />
            <span>{activeBranchInfo.supportPhone}</span>
          </a>
          <a
            href={activeBranchInfo.telegramSupport}
            target="_blank"
            rel="noreferrer"
            className="inline-flex flex-1 items-center justify-center gap-1.5 border border-[#DCDCD7] bg-[#F7F7F5] py-2.5 text-xs font-semibold text-[#111111]"
          >
            <Send className="h-3.5 w-3.5" />
            <span>Telegram Support</span>
          </a>
        </div>

        <form onSubmit={onSubmit} className="mt-4 space-y-2.5">
          <div className="grid grid-cols-2 gap-2">
            <select
              value={supportDepartment}
              onChange={(e) => onSetDepartment(e.target.value as Department)}
              className="min-h-[38px] border border-[#DCDCD7] bg-[#F7F7F5] px-3 text-xs font-semibold"
            >
              <option value="Women">Belika Women</option>
              <option value="Men">Belika Man</option>
              <option value="Kids">Belika Kids</option>
            </select>
            <input
              value={supportContact}
              onChange={(e) => onSetContact(e.target.value)}
              placeholder="Your phone / Telegram @"
              className="min-h-[38px] border border-[#DCDCD7] bg-[#F7F7F5] px-3 text-xs"
            />
          </div>
          <input
            value={supportTopic}
            onChange={(e) => onSetTopic(e.target.value)}
            placeholder="Topic"
            className="min-h-[38px] w-full border border-[#DCDCD7] bg-[#F7F7F5] px-3 text-xs font-semibold"
          />
          <textarea
            rows={3}
            value={supportBody}
            onChange={(e) => onSetBody(e.target.value)}
            placeholder={
              language === 'en'
                ? 'Write your message or describe your payment confirmation issue…'
                : 'መልእክትዎን ወይም የክፍያ ጥያቄዎን ይጻፉ…'
            }
            className="w-full border border-[#DCDCD7] bg-[#F7F7F5] p-3 text-xs"
          />
          <button
            type="submit"
            disabled={supportSending}
            className="min-h-[42px] w-full bg-[#C83228] text-xs font-semibold text-white hover:bg-[#AA271E]"
          >
            {supportSending
              ? 'Sending…'
              : language === 'en'
                ? 'Send Message to Belika'
                : 'መልእክት ላክ'}
          </button>
        </form>

        {supportMessages.length > 0 && (
          <div className="mt-5 border-t border-[#E6E6E2] pt-4">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#666664]">
              {language === 'en' ? 'Recent Support Tickets' : 'የቅርብ መልእክቶች'}
            </p>
            <div className="space-y-2">
              {supportMessages.slice(0, 3).map((msg) => (
                <div key={msg.id} className="border border-[#E6E6E2] bg-[#F7F7F5] p-2.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#111111]">{msg.topic}</span>
                    <span className="text-[10px] font-semibold uppercase text-[#5E5E5B]">
                      {msg.status}
                    </span>
                  </div>
                  <p className="mt-1 text-[#4A4A48]">{msg.message}</p>
                  {msg.reply && (
                    <p className="mt-1.5 border-t border-[#E6E6E2] pt-1.5 font-medium text-[#1F5E3B]">
                      Belika Reply: {msg.reply}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

interface ExpoExportModalProps {
  open: boolean;
  downloadTab: 'expo' | 'handoff';
  downloadingZip: string | null;
  expoAppSource: string;
  handoffGuideSource: string;
  onClose: () => void;
  onSetDownloadTab: (tab: 'expo' | 'handoff') => void;
  onDownloadZip: (endpoint: string, filename: string) => void;
  onToast: (msg: string) => void;
}

export function ExpoExportModal({
  open,
  downloadTab,
  downloadingZip,
  expoAppSource,
  handoffGuideSource,
  onClose,
  onSetDownloadTab,
  onDownloadZip,
  onToast,
}: ExpoExportModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl border border-[#E6E6E2] bg-white p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-xl font-bold text-[#111111]">
              {downloadTab === 'expo'
                ? 'Full-Featured Expo App.tsx'
                : 'Account Migration & Full Setup Guide'}
            </h3>
            <p className="text-xs text-[#666664]">
              {downloadTab === 'expo'
                ? 'Includes Categories, AI Upload/Color Detection, Camera Search, Comparison, Promos & Order Tracking.'
                : 'Complete architecture, Termux setup, API setup, and copy-paste prompt for a new AI Studio account.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center border border-[#DCDCD7] bg-white text-[#111111]"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mb-3 flex gap-1.5 border border-[#E6E6E2] bg-[#F7F7F5] p-1">
          <button
            type="button"
            onClick={() => onSetDownloadTab('expo')}
            className={`flex-1 px-3 py-1.5 text-xs font-semibold transition-colors ${
              downloadTab === 'expo'
                ? 'bg-[#111111] text-white'
                : 'text-[#5E5E5B] hover:text-[#111111]'
            }`}
          >
            Expo App.tsx
          </button>
          <button
            type="button"
            onClick={() => onSetDownloadTab('handoff')}
            className={`flex-1 px-3 py-1.5 text-xs font-semibold transition-colors ${
              downloadTab === 'handoff'
                ? 'bg-[#111111] text-white'
                : 'text-[#5E5E5B] hover:text-[#111111]'
            }`}
          >
            New Account Handoff (.md)
          </button>
        </div>

        <div className="mb-3 border border-[#E6E6E2] bg-[#F7F7F5] p-3 text-[11px] text-[#4A4A48]">
          {downloadTab === 'expo' ? (
            <>
              Tap <strong>Download Expo Bundle (.zip)</strong> so Expo Go loads all studio photos
              locally from <code>assets/</code> without any sign-in cookies.
            </>
          ) : (
            <>
              Download the full project archive below (<code>server.ts</code>, <code>src/</code>,{' '}
              <code>expo/</code>, <code>package.json</code>, <code>HANDOFF_SETUP.md</code>).
            </>
          )}
        </div>

        <div className="mb-4 flex flex-wrap gap-2">
          {downloadTab === 'expo' && (
            <button
              type="button"
              disabled={downloadingZip !== null}
              onClick={() => onDownloadZip('/api/export-expo.zip', 'belika-expo-bundle.zip')}
              className="inline-flex min-h-[40px] items-center gap-2 bg-[#C83228] px-4 py-2 text-xs font-bold text-white hover:bg-[#AA271E] disabled:opacity-60"
            >
              <Download className="h-4 w-4" />
              {downloadingZip === 'belika-expo-bundle.zip'
                ? 'Preparing Expo Bundle...'
                : 'Download Expo Bundle (.zip)'}
            </button>
          )}
          <button
            type="button"
            disabled={downloadingZip !== null}
            onClick={() =>
              onDownloadZip('/api/export-project.zip', 'belika-online-store-full-project.zip')
            }
            className="inline-flex min-h-[40px] items-center gap-2 border border-[#111111] bg-white px-4 py-2 text-xs font-bold text-[#111111] hover:bg-[#F7F7F5] disabled:opacity-60"
          >
            <Download className="h-4 w-4" />
            {downloadingZip === 'belika-online-store-full-project.zip'
              ? 'Preparing Full Project...'
              : 'Download Full Project (.zip)'}
          </button>
          <button
            type="button"
            onClick={() => {
              const content = downloadTab === 'expo' ? expoAppSource : handoffGuideSource;
              const filename = downloadTab === 'expo' ? 'App.tsx' : 'HANDOFF_SETUP.md';
              const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
              const url = URL.createObjectURL(blob);
              const link = document.createElement('a');
              link.href = url;
              link.download = filename;
              document.body.appendChild(link);
              link.click();
              document.body.removeChild(link);
              URL.revokeObjectURL(url);
              onToast(`Downloaded ${filename}`);
            }}
            className="inline-flex min-h-[40px] items-center gap-2 bg-[#111111] px-4 py-2 text-xs font-semibold text-white"
          >
            <Download className="h-4 w-4" />
            {downloadTab === 'expo' ? 'Download App.tsx only' : 'Download HANDOFF_SETUP.md'}
          </button>
          <button
            type="button"
            onClick={async () => {
              const content = downloadTab === 'expo' ? expoAppSource : handoffGuideSource;
              try {
                await navigator.clipboard.writeText(content);
                onToast(
                  downloadTab === 'expo'
                    ? 'Copied Expo App.tsx to clipboard'
                    : 'Copied Handoff Guide to clipboard',
                );
              } catch {
                onToast('Select and copy from the box below');
              }
            }}
            className="inline-flex min-h-[40px] items-center gap-2 border border-[#DCDCD7] bg-white px-4 py-2 text-xs font-semibold text-[#111111]"
          >
            <Copy className="h-4 w-4" />
            {downloadTab === 'expo' ? 'Copy Full Code' : 'Copy Handoff Guide'}
          </button>
        </div>

        <textarea
          readOnly
          value={downloadTab === 'expo' ? expoAppSource : handoffGuideSource}
          onFocus={(e) => e.currentTarget.select()}
          className="h-48 w-full border border-[#DCDCD7] bg-[#F7F7F5] p-3 font-mono text-[11px] text-[#111111] focus:outline-none"
        />
      </div>
    </div>
  );
}

interface TrackOrderLookupModalProps {
  open: boolean;
  language: Language;
  products?: Product[];
  localOrders: StoreOrder[];
  initialOrderId?: string;
  telegramUrl?: string;
  onClose: () => void;
  onMessageSupport: (orderId: string) => void;
  onToast: (msg: string) => void;
  orderStatusLabel: (status: OrderStatus) => string;
  renderOrderStepper: (status: OrderStatus) => React.ReactNode;
}

export function TrackOrderLookupModal({
  open,
  language,
  products = [],
  localOrders,
  initialOrderId,
  telegramUrl,
  onClose,
  onMessageSupport,
  onToast,
  orderStatusLabel,
  renderOrderStepper,
}: TrackOrderLookupModalProps) {
  const [orderIdInput, setOrderIdInput] = useState(initialOrderId || '');
  const [phoneInput, setPhoneInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [matchedOrder, setMatchedOrder] = useState<StoreOrder | null>(null);

  useEffect(() => {
    if (open && initialOrderId) {
      setOrderIdInput(initialOrderId);
    }
    if (!open) {
      setErrorMsg(null);
    }
  }, [open, initialOrderId]);

  if (!open) return null;
  const t = COPY[language];

  const normalizeDigits = (val: string) => {
    const digits = val.replace(/\D/g, '');
    return digits.length >= 9 ? digits.slice(-9) : digits;
  };

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const cleanId = orderIdInput.trim().toUpperCase();
    const phoneDigits = normalizeDigits(phoneInput);
    if (!cleanId || phoneDigits.length < 7) {
      setErrorMsg(
        language === 'en'
          ? 'Enter your Order ID (e.g. BL-123456) and phone number.'
          : 'የትዕዛዝ ቁጥር (BL-...) እና ስልክ ቁጥር ያስገቡ።',
      );
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(
        `/api/orders/track?orderId=${encodeURIComponent(cleanId)}&phone=${encodeURIComponent(phoneInput.trim())}`,
      );
      if (res.ok) {
        const data = await res.json();
        if (data?.order) {
          setMatchedOrder(data.order as StoreOrder);
          return;
        }
      }

      const localMatch = localOrders.find(
        (o) =>
          o.id.toUpperCase() === cleanId &&
          normalizeDigits(o.customerPhone) === phoneDigits,
      );
      if (localMatch) {
        setMatchedOrder(localMatch);
        return;
      }

      const errData = await res.json().catch(() => ({}));
      setMatchedOrder(null);
      setErrorMsg(
        errData?.error ||
          (language === 'en'
            ? 'No order found matching that Order ID and phone number.'
            : 'በዚህ የትዕዛዝ ቁጥር እና ስልክ የተመዘገበ ትዕዛዝ አልተገኘም።'),
      );
    } catch {
      const localMatch = localOrders.find(
        (o) =>
          o.id.toUpperCase() === cleanId &&
          normalizeDigits(o.customerPhone) === phoneDigits,
      );
      if (localMatch) {
        setMatchedOrder(localMatch);
      } else {
        setErrorMsg(
          language === 'en'
            ? 'Could not look up order right now. Please try again.'
            : 'ትዕዛዙን ማግኘት አልተቻለም። እባክዎ እንደገና ይሞክሩ።',
        );
      }
    } finally {
      setLoading(false);
    }
  };

  const handleCopyReceipt = async () => {
    if (!matchedOrder) return;
    try {
      await navigator.clipboard.writeText(formatOrderReceiptText(matchedOrder, products));
      onToast(
        language === 'en'
          ? 'Receipt copied! Paste it into Belika Telegram.'
          : 'ደረሰኙ ተቀድቷል! በበሊካ ቴሌግራም ላይ ይለጥፉት።',
      );
    } catch {
      // ignore
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[92vh] w-full max-w-md overflow-y-auto border border-[#E6E6E2] bg-white p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center bg-[#111111] text-white">
              <PackageSearch className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-display text-xl font-bold text-[#111111]">
                {language === 'en' ? 'Track Your Order' : 'ትዕዛዝዎን ይከታተሉ'}
              </h3>
              <p className="text-xs text-[#666664]">
                {language === 'en'
                  ? 'Live delivery status with Order ID & Phone'
                  : 'በትዕዛዝ ቁጥር እና ስልክ የማድረስ ሁኔታ ይመልከቱ'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close order tracker"
            className="flex h-9 w-9 items-center justify-center border border-[#DCDCD7] bg-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleLookup} className="mt-4 space-y-2.5">
          <div className="grid grid-cols-2 gap-2">
            <input
              value={orderIdInput}
              onChange={(e) => setOrderIdInput(e.target.value.toUpperCase())}
              placeholder="BL-123456"
              className="min-h-[42px] border border-[#DCDCD7] bg-[#F7F7F5] px-3 font-mono text-xs font-bold uppercase text-[#111111] focus:border-[#111111] focus:bg-white focus:outline-none"
            />
            <input
              type="tel"
              value={phoneInput}
              onChange={(e) => setPhoneInput(e.target.value)}
              placeholder="09..."
              className="min-h-[42px] border border-[#DCDCD7] bg-[#F7F7F5] px-3 text-xs font-semibold text-[#111111] tabular-nums focus:border-[#111111] focus:bg-white focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 bg-[#111111] text-xs font-semibold text-white transition hover:bg-[#C83228] disabled:opacity-60"
          >
            <Search className="h-3.5 w-3.5" />
            <span>
              {loading
                ? language === 'en'
                  ? 'Checking status…'
                  : 'በመፈለግ ላይ…'
                : language === 'en'
                  ? 'Check Order Status'
                  : 'ሁኔታውን አሳይ'}
            </span>
          </button>
        </form>

        {localOrders.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#8E8E89]">
              {language === 'en' ? 'Recent:' : 'የቅርብ:'}
            </span>
            {localOrders.slice(0, 3).map((ord) => (
              <button
                key={`quick-track-${ord.id}`}
                type="button"
                onClick={() => {
                  setOrderIdInput(ord.id);
                  setPhoneInput(ord.customerPhone);
                  setMatchedOrder(ord);
                  setErrorMsg(null);
                }}
                className="border border-[#E6E6E2] bg-[#F7F7F5] px-2 py-1 font-mono text-[10px] font-bold text-[#111111] hover:border-[#111111]"
              >
                {ord.id}
              </button>
            ))}
          </div>
        )}

        {errorMsg && (
          <p className="mt-3 border border-[#F2C6C2] bg-[#FDF2F2] px-3 py-2 text-xs font-medium text-[#C83228]">
            {errorMsg}
          </p>
        )}

        {matchedOrder && (
          <div className="mt-4 border border-[#E6E6E2] bg-[#F7F7F5] p-4">
            <div className="flex items-center justify-between border-b border-[#E6E6E2] pb-2">
              <span className="font-mono text-sm font-bold text-[#111111] tabular-nums">
                {matchedOrder.id}
              </span>
              <span className="bg-[#111111] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white">
                {orderStatusLabel(matchedOrder.status)}
              </span>
            </div>

            {renderOrderStepper(matchedOrder.status)}

            <div className="mt-3 space-y-1.5 text-xs text-[#4A4A48]">
              <p className="font-semibold text-[#111111]">
                {matchedOrder.customerName} · {matchedOrder.customerPhone}
              </p>
              <p>
                {matchedOrder.fulfillment === 'pickup'
                  ? t.pickup
                  : `${matchedOrder.deliveryCity ? `${matchedOrder.deliveryCity} · ` : ''}${matchedOrder.deliveryAddress || ''}`}
              </p>
              <ul className="space-y-1 border-t border-[#E6E6E2] pt-2">
                {matchedOrder.items.map((item) => {
                  const { name, unitPrice } = resolveOrderItemMeta(item, products);
                  return (
                    <li key={item.id} className="flex justify-between gap-2 tabular-nums">
                      <span className="truncate">
                        {name} ({item.size} · {item.color}) × {item.quantity}
                      </span>
                      {unitPrice > 0 && (
                        <span className="shrink-0 font-semibold text-[#111111]">
                          ETB {(unitPrice * item.quantity).toLocaleString('en-US')}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
              <div className="flex justify-between border-t border-[#E6E6E2] pt-2 text-sm font-bold text-[#111111] tabular-nums">
                <span>{t.total}</span>
                <span>ETB {matchedOrder.total.toLocaleString('en-US')}</span>
              </div>
            </div>

            <div className="mt-3 flex gap-2">
              <a
                href={telegramUrl || 'https://t.me/a_z0blc'}
                target="_blank"
                rel="noreferrer"
                onClick={() => void handleCopyReceipt()}
                className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 bg-[#111111] px-3 text-xs font-semibold text-white hover:bg-[#C83228]"
              >
                <Send className="h-3.5 w-3.5" />
                <span>{language === 'en' ? 'Send on Telegram' : 'በቴሌግራም ላክ'}</span>
              </a>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onMessageSupport(matchedOrder.id);
                }}
                className="min-h-[38px] flex-1 border border-[#DCDCD7] bg-white px-3 text-xs font-semibold text-[#111111] hover:border-[#111111]"
              >
                {language === 'en' ? 'Need Help?' : 'እርዳታ ጠይቅ'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
