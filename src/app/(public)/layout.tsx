import { CartProvider } from '@/components/cart/cart-provider';
import { PaymentInProgressBanner } from '@/components/payment/payment-in-progress';
import { getStoreSettings } from '@/server/catalog/menu';

export default async function PublicLayout({ children }: LayoutProps<'/'>) {
  const settings = await getStoreSettings();
  const options = [settings.deliveryEnabled && 'delivery', settings.pickupEnabled && 'pickup'].filter(Boolean) as ('delivery' | 'pickup')[];
  return (
    <CartProvider
      maxQtyPerItem={settings.maxQtyPerItem}
      maxItemsPerOrder={settings.maxItemsPerOrder}
      fulfillmentOptions={options.length ? options : ['pickup']}
      kitchenPhone={settings.kitchenPhone}
    >
      <PaymentInProgressBanner />
      {children}
    </CartProvider>
  );
}
