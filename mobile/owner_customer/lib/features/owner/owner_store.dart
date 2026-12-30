import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:kalai_core/kalai_core.dart';

import '../common/launch.dart';
import '../common/notifications_screen.dart';
import '../common/side_menu.dart';
import '../eco/eco_widgets.dart';
import '../eco/orders_screens.dart' show EcoItemsCard, EcoOrderCard, EcoOrderSummaryCard;

final ecoDashboardProvider = FutureProvider.autoDispose<EcoDashboard>((ref) {
  refreshEvery(ref, const Duration(seconds: 60));
  return ref.watch(ecoOwnerRepositoryProvider).dashboard();
});

final ownerEcoOrdersProvider = FutureProvider.autoDispose.family<List<EcoOrder>, (EcoOrderFilter, String)>((ref, args) {
  refreshEvery(ref, const Duration(seconds: 45));
  return ref.watch(ecoOwnerRepositoryProvider).orders(args.$1, search: args.$2);
});

final ownerEcoOrderProvider = FutureProvider.autoDispose.family<EcoOrder?, String>((ref, id) => ref.watch(ecoOwnerRepositoryProvider).order(id));

final ecoStockProvider = FutureProvider.autoDispose<List<EcoStockItem>>((ref) => ref.watch(ecoOwnerRepositoryProvider).stock());

/// Kalai Eco Plates for the owner: sales at a glance, orders to handle, and stock.
/// Products, prices, coupons, refunds and store settings stay on the admin website.
class StoreTab extends ConsumerStatefulWidget {
  const StoreTab({super.key});

  @override
  ConsumerState<StoreTab> createState() => _StoreTabState();
}

class _StoreTabState extends ConsumerState<StoreTab> {
  EcoOrderFilter _filter = EcoOrderFilter.needsAction;
  String _search = '';

  @override
  Widget build(BuildContext context) {
    final dashboard = ref.watch(ecoDashboardProvider);
    final orders = ref.watch(ownerEcoOrdersProvider((_filter, _search)));
    return Scaffold(
      appBar: AppBar(
        leading: menuButton(context),
        title: const Text('Eco Plates orders'),
        actions: [
          IconButton(tooltip: 'Stock', onPressed: () => context.push('/owner/stock'), icon: const Icon(Icons.inventory_rounded)),
          const NotificationBell(),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: () async {
          ref.invalidate(ecoDashboardProvider);
          ref.invalidate(ownerEcoOrdersProvider((_filter, _search)));
          await ref.read(ecoDashboardProvider.future);
        },
        child: CustomScrollView(
          slivers: [
            SliverToBoxAdapter(
              child: dashboard.when(
                loading: () => const Padding(padding: EdgeInsets.all(16), child: Skeleton(height: 120)),
                error: (e, _) => ErrorRetry(failure: AppFailure.from(e), onRetry: () => ref.invalidate(ecoDashboardProvider)),
                data: (d) => Padding(
                  padding: const EdgeInsets.fromLTRB(16, 8, 16, 0),
                  child: Column(
                    children: [
                      GridView.count(
                        crossAxisCount: 2,
                        shrinkWrap: true,
                        physics: const NeverScrollableScrollPhysics(),
                        mainAxisSpacing: 10,
                        crossAxisSpacing: 10,
                        childAspectRatio: 1.9,
                        children: [
                          StatTile(label: 'Sales this month', value: Fmt.compactMoney(d.salesMonth), icon: Icons.trending_up_rounded, color: KalaiColors.success),
                          StatTile(label: 'Orders today', value: '${d.ordersToday}', icon: Icons.shopping_bag_outlined),
                          StatTile(
                            label: 'To prepare',
                            value: '${d.pending + d.processing}',
                            icon: Icons.inventory_2_outlined,
                            color: KalaiColors.warning,
                            onTap: () => setState(() => _filter = EcoOrderFilter.needsAction),
                          ),
                          StatTile(
                            label: 'Low or out of stock',
                            value: '${d.lowStock + d.outOfStock}',
                            icon: Icons.warning_amber_rounded,
                            color: d.outOfStock > 0 ? KalaiColors.danger : KalaiColors.warning,
                            onTap: () => context.push('/owner/stock'),
                          ),
                        ],
                      ),
                      if (d.codToCollect > 0 || d.cancellationRequested > 0)
                        Card(
                          margin: const EdgeInsets.only(top: 10),
                          child: ListTile(
                            leading: const Icon(Icons.info_outline),
                            title: Text([
                              if (d.cancellationRequested > 0) '${d.cancellationRequested} cancellation request${d.cancellationRequested == 1 ? '' : 's'}',
                              if (d.codToCollect > 0) '${Fmt.money(d.codToCollect)} cash to collect',
                            ].join(' · ')),
                          ),
                        ),
                    ],
                  ),
                ),
              ),
            ),
            SliverToBoxAdapter(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(16, 12, 16, 4),
                child: TextField(
                  decoration: const InputDecoration(hintText: 'Search order number', prefixIcon: Icon(Icons.search)),
                  onSubmitted: (v) => setState(() => _search = v.trim()),
                ),
              ),
            ),
            SliverToBoxAdapter(
              child: SizedBox(
                height: 48,
                child: ListView(
                  scrollDirection: Axis.horizontal,
                  padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
                  children: [
                    for (final f in EcoOrderFilter.values)
                      Padding(
                        padding: const EdgeInsets.only(right: 8),
                        child: ChoiceChip(label: Text(f.label), selected: _filter == f, onSelected: (_) => setState(() => _filter = f)),
                      ),
                  ],
                ),
              ),
            ),
            orders.when(
              loading: () => const SliverToBoxAdapter(child: SizedBox(height: 300, child: SkeletonList(count: 3))),
              error: (e, _) => SliverToBoxAdapter(
                child: ErrorRetry(failure: AppFailure.from(e), onRetry: () => ref.invalidate(ownerEcoOrdersProvider((_filter, _search)))),
              ),
              data: (list) => list.isEmpty
                  ? const SliverToBoxAdapter(child: EmptyState(icon: Icons.inbox_outlined, title: 'No orders here'))
                  : SliverPadding(
                      padding: const EdgeInsets.fromLTRB(16, 8, 16, 32),
                      sliver: SliverList.separated(
                        itemCount: list.length,
                        separatorBuilder: (_, _) => const SizedBox(height: 10),
                        itemBuilder: (_, i) => EcoOrderCard(order: list[i], path: '/owner/store/order/${list[i].id}', showCustomer: true),
                      ),
                    ),
            ),
          ],
        ),
      ),
    );
  }
}

/// One store order for the owner: move it along, add courier details, call the customer.
class OwnerEcoOrderScreen extends ConsumerWidget {
  const OwnerEcoOrderScreen({super.key, required this.orderId});
  final String orderId;

  void _refresh(WidgetRef ref) {
    ref.invalidate(ownerEcoOrderProvider(orderId));
    ref.invalidate(ownerEcoOrdersProvider);
    ref.invalidate(ecoDashboardProvider);
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final order = ref.watch(ownerEcoOrderProvider(orderId));
    return Scaffold(
      appBar: AppBar(title: Text(order.value?.number ?? 'Order')),
      body: AsyncView(
        value: order,
        onRetry: () => ref.invalidate(ownerEcoOrderProvider(orderId)),
        data: (o) {
          if (o == null) return const EmptyState(icon: Icons.search_off_rounded, title: 'Order not found');
          final next = o.status.ownerNext;
          return ListView(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 32),
            children: [
              EcoOrderSummaryCard(order: o),
              if (o.contactPhone != null)
                Padding(
                  padding: const EdgeInsets.only(bottom: 8),
                  child: FilledButton.tonalIcon(onPressed: () => callNumber(context, o.contactPhone), icon: const Icon(Icons.call), label: const Text('Call customer')),
                ),
              if (next.isNotEmpty) ...[
                const SectionTitle('Move this order'),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    for (final s in next)
                      s == EcoOrderStatus.cancelled
                          ? OutlinedButton.icon(
                              style: OutlinedButton.styleFrom(foregroundColor: KalaiColors.danger),
                              onPressed: () async {
                                final reason = await askReason(context, title: 'Cancel order ${o.number}?', hint: 'Reason for the customer', action: 'Cancel order');
                                if (reason == null || !context.mounted) return;
                                await runAction(context, () => ref.read(ecoOwnerRepositoryProvider).setStatus(o.id, s, note: reason), success: 'Order cancelled');
                                _refresh(ref);
                              },
                              icon: const Icon(Icons.cancel_outlined),
                              label: const Text('Cancel'),
                            )
                          : FilledButton.icon(
                              onPressed: () async {
                                if (!await confirmAction(context, title: 'Mark as ${s.label.toLowerCase()}?', action: s.label)) return;
                                if (!context.mounted) return;
                                await runAction(context, () => ref.read(ecoOwnerRepositoryProvider).setStatus(o.id, s), success: 'Updated');
                                _refresh(ref);
                              },
                              icon: const Icon(Icons.arrow_forward_rounded),
                              label: Text(s.label),
                            ),
                  ],
                ),
                if (o.status == EcoOrderStatus.cancellationRequested && o.isPaid)
                  Padding(
                    padding: const EdgeInsets.only(top: 8),
                    child: Text('This order is paid. After cancelling, issue the refund from the admin website (Store › Orders).',
                        style: Theme.of(context).textTheme.bodySmall),
                  ),
              ],
              if (!o.status.isClosed)
                Padding(
                  padding: const EdgeInsets.only(top: 12),
                  child: OutlinedButton.icon(
                    onPressed: () => _shipment(context, ref, o),
                    icon: const Icon(Icons.local_shipping_outlined),
                    label: Text(o.courier == null ? 'Add courier and tracking' : 'Edit courier and tracking'),
                  ),
                ),
              const SizedBox(height: 8),
              EcoItemsCard(order: o),
              if (o.history.isNotEmpty) ...[
                const SectionTitle('History'),
                Card(
                  child: Column(
                    children: [
                      for (final h in o.history.reversed)
                        ListTile(dense: true, leading: EcoStatusChip(h.status), title: Text(h.note ?? ''), trailing: Text(Fmt.dateTime(h.at))),
                    ],
                  ),
                ),
              ],
            ],
          );
        },
      ),
    );
  }

  Future<void> _shipment(BuildContext context, WidgetRef ref, EcoOrder o) async {
    final courier = TextEditingController(text: o.courier ?? '');
    final number = TextEditingController(text: o.trackingNumber ?? '');
    final url = TextEditingController(text: o.trackingUrl ?? '');
    var estimated = o.estimatedDelivery;
    final saved = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (context) => StatefulBuilder(
        builder: (context, setState) => Padding(
          padding: EdgeInsets.fromLTRB(16, 0, 16, MediaQuery.viewInsetsOf(context).bottom + 16),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text('Courier and tracking', style: Theme.of(context).textTheme.titleLarge),
              const SizedBox(height: 12),
              TextField(controller: courier, maxLength: 80, decoration: const InputDecoration(labelText: 'Courier')),
              TextField(controller: number, maxLength: 60, decoration: const InputDecoration(labelText: 'Tracking number')),
              TextField(controller: url, maxLength: 300, keyboardType: TextInputType.url, decoration: const InputDecoration(labelText: 'Tracking link (https://…)')),
              ListTile(
                contentPadding: EdgeInsets.zero,
                leading: const Icon(Icons.event_outlined),
                title: Text(estimated == null ? 'Expected delivery date' : 'Expected ${Fmt.date(estimated)}'),
                onTap: () async {
                  final now = DateTime.now();
                  final picked = await showDatePicker(context: context, firstDate: now.subtract(const Duration(days: 1)), lastDate: now.add(const Duration(days: 90)), initialDate: estimated ?? now);
                  if (picked != null) setState(() => estimated = picked);
                },
              ),
              FilledButton(
                onPressed: () async {
                  final link = url.text.trim();
                  if (link.isNotEmpty && !link.startsWith('https://')) return showMessage(context, 'The tracking link must start with https://', error: true);
                  final ok = await runAction(
                    context,
                    () => ref.read(ecoOwnerRepositoryProvider).updateShipment(o.id, courier: courier.text.trim(), trackingNumber: number.text.trim(), trackingUrl: link, estimated: estimated),
                  );
                  if (ok && context.mounted) Navigator.pop(context, true);
                },
                child: const Text('Save and tell the customer'),
              ),
            ],
          ),
        ),
      ),
    );
    if (saved == true) _refresh(ref);
  }
}

/// Stock of every pack, lowest first, with quick adjustments (`eco_adjust_stock`).
class EcoStockScreen extends ConsumerWidget {
  const EcoStockScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final stock = ref.watch(ecoStockProvider);
    return Scaffold(
      appBar: AppBar(title: const Text('Stock')),
      body: RefreshIndicator(
        onRefresh: () => ref.refresh(ecoStockProvider.future),
        child: AsyncView(
          value: stock,
          onRetry: () => ref.invalidate(ecoStockProvider),
          data: (items) => items.isEmpty
              ? ListView(children: const [EmptyState(icon: Icons.inventory_outlined, title: 'No products yet', message: 'Add products on the admin website.')])
              : ListView.separated(
                  padding: const EdgeInsets.all(16),
                  itemCount: items.length,
                  separatorBuilder: (_, _) => const SizedBox(height: 8),
                  itemBuilder: (_, i) {
                    final s = items[i];
                    return Card(
                      margin: EdgeInsets.zero,
                      child: ListTile(
                        title: Text(s.product, style: const TextStyle(fontWeight: FontWeight.w700)),
                        subtitle: Text('${s.variant} · ${s.sku}'),
                        trailing: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Pill(
                              label: '${s.stock} in stock',
                              color: s.isOut ? KalaiColors.danger : (s.isLow ? KalaiColors.warning : KalaiColors.success),
                            ),
                            IconButton(tooltip: 'Adjust stock', icon: const Icon(Icons.edit_outlined), onPressed: () => _adjust(context, ref, s)),
                          ],
                        ),
                      ),
                    );
                  },
                ),
        ),
      ),
    );
  }

  Future<void> _adjust(BuildContext context, WidgetRef ref, EcoStockItem s) async {
    final amount = TextEditingController();
    final note = TextEditingController();
    var reason = 'restock';
    final done = await showDialog<bool>(
      context: context,
      builder: (context) => StatefulBuilder(
        builder: (context, setState) => AlertDialog(
          title: Text('${s.product} · ${s.variant}'),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text('Now ${s.stock} in stock'),
              const SizedBox(height: 12),
              DropdownButtonFormField<String>(
                initialValue: reason,
                decoration: const InputDecoration(labelText: 'Reason'),
                items: const [
                  DropdownMenuItem(value: 'restock', child: Text('Restock (add)')),
                  DropdownMenuItem(value: 'return', child: Text('Customer return (add)')),
                  DropdownMenuItem(value: 'damaged', child: Text('Damaged (remove)')),
                  DropdownMenuItem(value: 'correction', child: Text('Correction (add or remove)')),
                ],
                onChanged: (v) => setState(() => reason = v ?? reason),
              ),
              TextField(
                controller: amount,
                keyboardType: const TextInputType.numberWithOptions(signed: true),
                decoration: InputDecoration(labelText: reason == 'correction' ? 'Change (use − to remove)' : 'Quantity'),
              ),
              TextField(controller: note, decoration: const InputDecoration(labelText: 'Note (optional)')),
            ],
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(context), child: const Text('Back')),
            FilledButton(
              onPressed: () async {
                final raw = int.tryParse(amount.text.trim().replaceAll('−', '-'));
                if (raw == null || raw == 0) return showMessage(context, 'Enter a quantity', error: true);
                final change = switch (reason) { 'damaged' => -raw.abs(), 'correction' => raw, _ => raw.abs() };
                final ok = await runAction(
                  context,
                  () => ref.read(ecoOwnerRepositoryProvider).adjustStock(s.variantId, change, reason, note: note.text.trim().isEmpty ? null : note.text.trim()),
                  success: 'Stock updated',
                );
                if (ok && context.mounted) Navigator.pop(context, true);
              },
              child: const Text('Save'),
            ),
          ],
        ),
      ),
    );
    if (done == true) {
      ref.invalidate(ecoStockProvider);
      ref.invalidate(ecoDashboardProvider);
    }
  }
}
