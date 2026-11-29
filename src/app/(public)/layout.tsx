import { CartProvider } from '@/components/cart/cart-provider';
import { getStoreSettings } from '@/server/catalog/menu';

export default async function PublicLayout({ children }: LayoutProps<'/'>) {
  const settings = await getStoreSettings();
  return <CartProvider maxQtyPerItem={settings.maxQtyPerItem}>{children}</CartProvider>;
}
