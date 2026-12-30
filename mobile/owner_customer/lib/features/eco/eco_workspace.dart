import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:kalai_core/kalai_core.dart';

import '../customer/workspace_widgets.dart';
import 'eco_payment.dart';
import 'eco_providers.dart';
import 'eco_widgets.dart';
import 'shop_screen.dart' show ProductTile;

/// The customer's saved products.
final ecoWishlistProvider = FutureProvider.autoDispose<List<EcoProductCard>>((ref) => ref.watch(ecoRepositoryProvider).wishlist());

/// "Your store activity", as on the website's Kalai Eco Plates workspace: tabs (overview, orders,
/// addresses, bulk orders, wishlist, visit store), four numbers, an unpaid-order reminder and
/// recent orders.
class EcoWorkspace extends ConsumerWidget {
  const EcoWorkspace({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final theme = Theme.of(context);
    final color = Business.ecoPlates.color;
    final orders = ref.watch(myEcoOrdersProvider);
    final addresses = ref.watch(ecoAddressesProvider).value ?? const <EcoAddress>[];
    final list = orders.value ?? const <EcoOrder>[];
    final inProgress = list.where((o) => !o.status.isClosed && o.status != EcoOrderStatus.pendingPayment && o.status != EcoOrderStatus.paymentFailed).length;
    final paid = list.where((o) => o.isPaid).fold<double>(0, (sum, o) => sum + o.total);
    final unpaid = list.where((o) => o.canPay).toList();

    return RefreshIndicator(
      onRefresh: () async {
        ref.invalidate(ecoAddressesProvider);
        ref.invalidate(myEcoOrdersProvider);
        await ref.read(myEcoOrdersProvider.future);
      },
      child: ListView(
        padding: EdgeInsets.zero,
        children: [
          PageTop(icon: Business.ecoPlates.icon, color: color, eyebrow: 'Your workspace', title: 'Kalai Eco Plates'),
          const SizedBox(height: 6),
          WorkspaceTabs(color: color, tabs: [
            const WorkspaceTab(Icons.dashboard_outlined, 'Overview', null),
            WorkspaceTab(Icons.inventory_2_outlined, 'Orders', () => context.push('/customer/orders')),
            WorkspaceTab(Icons.location_on_outlined, 'Addresses', () => context.push('/customer/addresses')),
            WorkspaceTab(Icons.request_quote_outlined, 'Bulk orders', () => context.push('/customer/enquiry/new?business=kalai-eco-plates')),
            WorkspaceTab(Icons.favorite_border_rounded, 'Wishlist', () => context.push('/customer/wishlist')),
            WorkspaceTab(Icons.storefront_rounded, 'Visit store', () => context.push('/shop/home')),
          ]),
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 14, 16, 100),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  crossAxisAlignment: CrossAxisAlignment.end,
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text('Your store activity', style: theme.textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.w800)),
                          Text('Orders, deliveries and saved addresses at a glance.',
                              style: theme.textTheme.bodyMedium?.copyWith(color: theme.colorScheme.onSurfaceVariant)),
                        ],
                      ),
                    ),
                    TextButton(
                      onPressed: () => context.push('/shop/home'),
                      child: Text('Go to the store', style: TextStyle(color: color, fontWeight: FontWeight.w800)),
                    ),
                  ],
                ),
                const SizedBox(height: 14),
                StatGrid(children: [
                  StatCard(icon: Icons.inventory_2_outlined, label: 'Orders', value: '${list.length}', onTap: () => context.push('/customer/orders')),
                  StatCard(icon: Icons.local_shipping_outlined, label: 'In progress', value: '$inProgress', color: KalaiColors.cyan),
                  StatCard(icon: Icons.currency_rupee_rounded, label: 'Total paid', value: Fmt.money(paid), color: color),
                  StatCard(
                    icon: Icons.location_on_outlined,
                    label: 'Saved addresses',
                    value: '${addresses.length}',
                    color: KalaiColors.violet,
                    onTap: () => context.push('/customer/addresses'),
                  ),
                ]),
                if (unpaid.isNotEmpty)
                  Card(
                    margin: const EdgeInsets.only(bottom: 14),
                    color: KalaiColors.warning.withValues(alpha: 0.12),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16), side: BorderSide(color: KalaiColors.warning.withValues(alpha: 0.5))),
                    child: Padding(
                      padding: const EdgeInsets.fromLTRB(16, 8, 8, 8),
                      child: Row(
                        children: [
                          Expanded(
                            child: Text('${unpaid.length} ${unpaid.length == 1 ? 'order is' : 'orders are'} waiting for payment.'),
                          ),
                          TextButton(
                            onPressed: () async {
                              await EcoPayment.of(ref).pay(context, unpaid.first.id);
                              ref.invalidate(myEcoOrdersProvider);
                            },
                            child: const Text('Pay now', style: TextStyle(fontWeight: FontWeight.w800, decoration: TextDecoration.underline)),
                          ),
                        ],
                      ),
                    ),
                  ),
                PanelCard(
                  title: 'Recent orders',
                  onViewAll: list.isEmpty ? null : () => context.push('/customer/orders'),
                  child: orders.when(
                    loading: () => const Padding(padding: EdgeInsets.all(16), child: LinearProgressIndicator()),
                    error: (e, _) => ErrorRetry(failure: AppFailure.from(e), onRetry: () => ref.invalidate(myEcoOrdersProvider)),
                    data: (all) => all.isEmpty
                        ? Padding(
                            padding: const EdgeInsets.symmetric(vertical: 12),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                const Text("You haven't ordered yet."),
                                TextButton(onPressed: () => context.push('/shop/home'), child: const Text('Visit the store')),
                              ],
                            ),
                          )
                        : Column(children: [for (final (i, o) in all.take(5).indexed) _OrderRow(order: o, divider: i > 0)]),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _OrderRow extends StatelessWidget {
  const _OrderRow({required this.order, required this.divider});
  final EcoOrder order;
  final bool divider;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final o = order;
    return InkWell(
      onTap: () => context.push('/customer/order/${o.id}'),
      child: Container(
        padding: const EdgeInsets.symmetric(vertical: 12),
        decoration: divider ? BoxDecoration(border: Border(top: BorderSide(color: theme.dividerColor.withValues(alpha: 0.4)))) : null,
        child: Row(
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(o.number, style: const TextStyle(fontWeight: FontWeight.w800)),
                  const SizedBox(height: 2),
                  Text(
                    '${Fmt.date(o.createdAt)} · ${o.itemCount} item${o.itemCount == 1 ? '' : 's'} · ${o.isCod ? 'Cash on delivery' : 'Online'} · ${o.isPaid ? 'Paid' : 'Not paid'}',
                    style: theme.textTheme.bodySmall?.copyWith(color: theme.colorScheme.onSurfaceVariant),
                  ),
                ],
              ),
            ),
            const SizedBox(width: 8),
            Column(
              crossAxisAlignment: CrossAxisAlignment.end,
              children: [
                Text(Fmt.money(o.total), style: const TextStyle(fontWeight: FontWeight.w800)),
                const SizedBox(height: 4),
                EcoStatusChip(o.status),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

/// The customer's wishlist, as on the website: saved products, each removable.
class EcoWishlistScreen extends ConsumerWidget {
  const EcoWishlistScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final items = ref.watch(ecoWishlistProvider);
    return Scaffold(
      appBar: AppBar(title: const Text('Wishlist')),
      body: RefreshIndicator(
        onRefresh: () => ref.refresh(ecoWishlistProvider.future),
        child: AsyncView(
          value: items,
          onRetry: () => ref.invalidate(ecoWishlistProvider),
          data: (list) => list.isEmpty
              ? ListView(children: [
                  const SizedBox(height: 60),
                  const EmptyState(icon: Icons.favorite_border_rounded, title: 'Your wishlist is empty', message: 'Tap the heart on a product to save it here.'),
                  Center(child: TextButton(onPressed: () => context.push('/shop/home'), child: const Text('Visit the store'))),
                ])
              : GridView.builder(
                  padding: const EdgeInsets.all(16),
                  gridDelegate: const SliverGridDelegateWithMaxCrossAxisExtent(maxCrossAxisExtent: 220, mainAxisExtent: 300, crossAxisSpacing: 12, mainAxisSpacing: 12),
                  itemCount: list.length,
                  itemBuilder: (_, i) => Stack(
                    children: [
                      Positioned.fill(child: ProductTile(product: list[i])),
                      Positioned(
                        top: 6,
                        right: 6,
                        child: IconButton.filledTonal(
                          tooltip: 'Remove from wishlist',
                          icon: const Icon(Icons.favorite_rounded, color: KalaiColors.danger),
                          onPressed: () async {
                            final ok = await runAction(context, () => ref.read(ecoRepositoryProvider).toggleWishlist(list[i].id), success: 'Removed from your wishlist');
                            if (ok) ref.invalidate(ecoWishlistProvider);
                          },
                        ),
                      ),
                    ],
                  ),
                ),
        ),
      ),
    );
  }
}
