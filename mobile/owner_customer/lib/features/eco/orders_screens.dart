import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:kalai_core/kalai_core.dart';
import 'package:url_launcher/url_launcher.dart';

import 'eco_payment.dart';
import 'eco_providers.dart';
import 'eco_widgets.dart';

/// The customer's Kalai Eco Plates orders, newest first.
class EcoOrdersScreen extends ConsumerWidget {
  const EcoOrdersScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final orders = ref.watch(myEcoOrdersProvider);
    return Scaffold(
      appBar: AppBar(title: const Text('My orders')),
      body: RefreshIndicator(
        onRefresh: () => ref.refresh(myEcoOrdersProvider.future),
        child: AsyncView(
          value: orders,
          onRetry: () => ref.invalidate(myEcoOrdersProvider),
          data: (list) => list.isEmpty
              ? ListView(children: [
                  EmptyState(
                    icon: Icons.inventory_2_outlined,
                    title: 'No orders yet',
                    action: FilledButton(onPressed: () => context.push('/shop'), child: const Text('Visit the shop')),
                  ),
                ])
              : ListView.separated(
                  padding: const EdgeInsets.all(16),
                  itemCount: list.length,
                  separatorBuilder: (_, _) => const SizedBox(height: 10),
                  itemBuilder: (_, i) => EcoOrderCard(order: list[i], path: '/customer/order/${list[i].id}'),
                ),
        ),
      ),
    );
  }
}

class EcoOrderCard extends StatelessWidget {
  const EcoOrderCard({super.key, required this.order, required this.path, this.showCustomer = false});
  final EcoOrder order;
  final String path;
  final bool showCustomer;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Card(
      margin: EdgeInsets.zero,
      child: InkWell(
        borderRadius: BorderRadius.circular(20),
        onTap: () => context.push(path),
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Row(
            children: [
              CircleAvatar(
                backgroundColor: Business.ecoPlates.color.withValues(alpha: 0.12),
                child: Icon(Icons.inventory_2_outlined, color: Business.ecoPlates.color),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(order.number, style: theme.textTheme.titleSmall?.copyWith(fontWeight: FontWeight.w800)),
                    Text(
                      [
                        if (showCustomer && order.customerName.isNotEmpty) order.customerName,
                        Fmt.dateTime(order.createdAt),
                        '${order.itemCount} item${order.itemCount == 1 ? '' : 's'}',
                        order.isCod ? 'Cash on delivery' : 'Online',
                      ].join(' · '),
                      style: theme.textTheme.bodySmall,
                    ),
                    const SizedBox(height: 6),
                    EcoStatusChip(order.status),
                  ],
                ),
              ),
              Text(Fmt.money(order.total), style: theme.textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w800)),
            ],
          ),
        ),
      ),
    );
  }
}

/// One order: progress, items, totals, delivery details, pay, cancel and review.
class EcoOrderScreen extends ConsumerWidget {
  const EcoOrderScreen({super.key, required this.orderId});
  final String orderId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final order = ref.watch(ecoOrderProvider(orderId));
    return Scaffold(
      appBar: AppBar(title: Text(order.value?.number ?? 'Order')),
      body: AsyncView(
        value: order,
        onRetry: () => ref.invalidate(ecoOrderProvider(orderId)),
        data: (o) => o == null
            ? const EmptyState(icon: Icons.search_off_rounded, title: 'Order not found')
            : RefreshIndicator(
                onRefresh: () => ref.refresh(ecoOrderProvider(orderId).future),
                child: ListView(
                  padding: const EdgeInsets.fromLTRB(16, 8, 16, 32),
                  children: [
                    EcoOrderSummaryCard(order: o),
                    if (o.canPay) ...[
                      const SizedBox(height: 12),
                      FilledButton.icon(
                        style: FilledButton.styleFrom(backgroundColor: Business.ecoPlates.color, minimumSize: const Size.fromHeight(50)),
                        onPressed: () => EcoPayment.of(ref).pay(context, o.id),
                        icon: const Icon(Icons.lock_rounded),
                        label: Text('Pay ${Fmt.money(o.total)}'),
                      ),
                      if (o.expiresAt != null)
                        Padding(
                          padding: const EdgeInsets.only(top: 6),
                          child: Text('Pay before ${Fmt.dateTime(o.expiresAt)} or the order is released.', style: Theme.of(context).textTheme.bodySmall),
                        ),
                    ],
                    EcoProgress(order: o),
                    EcoItemsCard(order: o, onReview: o.status == EcoOrderStatus.delivered ? (item) => _review(context, ref, item) : null),
                    if (o.courier != null || o.trackingNumber != null || o.trackingUrl != null) _Shipment(order: o),
                    if (o.canCancel) ...[
                      const SizedBox(height: 16),
                      OutlinedButton.icon(
                        style: OutlinedButton.styleFrom(foregroundColor: KalaiColors.danger),
                        onPressed: () async {
                          final reason = await askReason(context, title: 'Cancel this order?', hint: 'Reason (optional)', action: 'Cancel order', required: false);
                          if (reason == null || !context.mounted) return;
                          try {
                            final result = await ref.read(ecoRepositoryProvider).cancelOrder(o.id, reason.isEmpty ? null : reason);
                            if (context.mounted) {
                              showMessage(context, result == 'requested'
                                  ? 'Cancellation requested. The store will refund your payment once it is approved.'
                                  : 'Order cancelled.');
                            }
                          } catch (e) {
                            if (context.mounted) showMessage(context, AppFailure.from(e).message, error: true);
                          }
                          ref.invalidate(ecoOrderProvider(o.id));
                          ref.invalidate(myEcoOrdersProvider);
                        },
                        icon: const Icon(Icons.cancel_outlined),
                        label: const Text('Cancel order'),
                      ),
                    ],
                  ],
                ),
              ),
      ),
    );
  }

  Future<void> _review(BuildContext context, WidgetRef ref, EcoOrderItem item) async {
    final productId = item.productId;
    if (productId == null) return;
    var rating = 5;
    final title = TextEditingController();
    final body = TextEditingController();
    final sent = await showDialog<bool>(
      context: context,
      builder: (context) => StatefulBuilder(
        builder: (context, setState) => AlertDialog(
          title: Text('Review ${item.productName}'),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    for (var s = 1; s <= 5; s++)
                      IconButton(
                        tooltip: '$s stars',
                        onPressed: () => setState(() => rating = s),
                        icon: Icon(s <= rating ? Icons.star_rounded : Icons.star_outline_rounded, color: KalaiColors.warning, size: 32),
                      ),
                  ],
                ),
                TextField(controller: title, maxLength: 120, decoration: const InputDecoration(labelText: 'Title (optional)')),
                TextField(controller: body, maxLength: 2000, maxLines: 4, decoration: const InputDecoration(labelText: 'Your review')),
              ],
            ),
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(context), child: const Text('Back')),
            FilledButton(
              onPressed: () async {
                if (body.text.trim().length < 5) return showMessage(context, 'Write at least a few words', error: true);
                final ok = await runAction(
                  context,
                  () => ref.read(ecoRepositoryProvider).submitReview(
                        productId: productId,
                        rating: rating,
                        title: title.text.trim().isEmpty ? null : title.text.trim(),
                        body: body.text.trim(),
                      ),
                );
                if (ok && context.mounted) Navigator.pop(context, true);
              },
              child: const Text('Send review'),
            ),
          ],
        ),
      ),
    );
    if (sent == true && context.mounted) showMessage(context, 'Thank you! Your review will appear once the store approves it.');
  }
}

class EcoOrderSummaryCard extends StatelessWidget {
  const EcoOrderSummaryCard({super.key, required this.order});
  final EcoOrder order;

  @override
  Widget build(BuildContext context) {
    final o = order;
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(children: [Expanded(child: EcoStatusChip(o.status)), Text(Fmt.money(o.total), style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800))]),
            const SizedBox(height: 10),
            InfoRow(icon: Icons.event_outlined, label: 'Placed', value: Fmt.dateTime(o.createdAt)),
            InfoRow(
              icon: Icons.payments_outlined,
              label: 'Payment',
              value: '${o.isCod ? 'Cash on delivery' : 'Online'} · ${Fmt.titleCase(o.paymentStatus)}',
            ),
            if (o.addressLine.isNotEmpty) InfoRow(icon: Icons.place_outlined, label: 'Deliver to', value: '${o.customerName}\n${o.addressLine}'),
            if (o.contactPhone != null) InfoRow(icon: Icons.call_outlined, label: 'Phone', value: o.contactPhone!),
            if (o.estimatedDelivery != null) InfoRow(icon: Icons.local_shipping_outlined, label: 'Expected', value: Fmt.date(o.estimatedDelivery)),
            if (o.cancelReason != null) InfoRow(icon: Icons.info_outline, label: 'Cancellation reason', value: o.cancelReason!),
            if (o.notes != null) InfoRow(icon: Icons.sticky_note_2_outlined, label: 'Note', value: o.notes!),
          ],
        ),
      ),
    );
  }
}

/// The steps from confirmed to delivered, as on the website's order page.
class EcoProgress extends StatelessWidget {
  const EcoProgress({super.key, required this.order});
  final EcoOrder order;

  @override
  Widget build(BuildContext context) {
    final reached = EcoOrderStatus.steps.indexOf(order.status);
    if (reached < 0) return const SizedBox.shrink();
    final theme = Theme.of(context);
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          children: [
            for (var i = 0; i < EcoOrderStatus.steps.length; i++)
              Row(
                children: [
                  Icon(
                    i <= reached ? Icons.check_circle_rounded : Icons.radio_button_unchecked,
                    color: i <= reached ? Business.ecoPlates.color : theme.disabledColor,
                    size: 22,
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Padding(
                      padding: const EdgeInsets.symmetric(vertical: 6),
                      child: Text(EcoOrderStatus.steps[i].label, style: TextStyle(fontWeight: i == reached ? FontWeight.w800 : FontWeight.w500)),
                    ),
                  ),
                  if (order.history.where((h) => h.status == EcoOrderStatus.steps[i]).firstOrNull case final h?)
                    Text(Fmt.dateTime(h.at), style: theme.textTheme.bodySmall),
                ],
              ),
          ],
        ),
      ),
    );
  }
}

class EcoItemsCard extends StatelessWidget {
  const EcoItemsCard({super.key, required this.order, this.onReview});
  final EcoOrder order;
  final void Function(EcoOrderItem item)? onReview;

  @override
  Widget build(BuildContext context) {
    final o = order;
    Widget row(String label, String value, {bool bold = false}) => Padding(
          padding: const EdgeInsets.symmetric(vertical: 2),
          child: Row(children: [
            Expanded(child: Text(label, style: bold ? const TextStyle(fontWeight: FontWeight.w800) : null)),
            Text(value, style: bold ? const TextStyle(fontWeight: FontWeight.w800) : null),
          ]),
        );
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text('Items', style: Theme.of(context).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w800)),
            for (final item in o.items)
              ListTile(
                contentPadding: EdgeInsets.zero,
                leading: SizedBox(width: 48, height: 48, child: EcoImage(item.imagePath, radius: 10)),
                title: Text(item.productName),
                subtitle: Text('${item.variantName} · ${item.quantity} × ${Fmt.money(item.unitPrice)}'),
                trailing: onReview != null && item.productId != null
                    ? TextButton(onPressed: () => onReview!(item), child: const Text('Review'))
                    : Text(Fmt.money(item.lineTotal)),
              ),
            const Divider(),
            row('Subtotal', Fmt.money(o.subtotal)),
            if (o.discount > 0) row('Discount', '− ${Fmt.money(o.discount)}'),
            row('Delivery', o.shipping == 0 ? 'Free' : Fmt.money(o.shipping)),
            if (o.taxTotal > 0) row('GST', Fmt.money(o.taxTotal)),
            row('Total', Fmt.money(o.total), bold: true),
          ],
        ),
      ),
    );
  }
}

class _Shipment extends StatelessWidget {
  const _Shipment({required this.order});
  final EcoOrder order;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Delivery', style: Theme.of(context).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w800)),
            if (order.courier != null) InfoRow(icon: Icons.local_shipping_outlined, label: 'Courier', value: order.courier!),
            if (order.trackingNumber != null) InfoRow(icon: Icons.qr_code_2_rounded, label: 'Tracking number', value: order.trackingNumber!),
            if (order.trackingUrl != null)
              TextButton.icon(
                onPressed: () => launchUrl(Uri.parse(order.trackingUrl!), mode: LaunchMode.externalApplication).catchError((_) => false),
                icon: const Icon(Icons.open_in_new),
                label: const Text('Track the parcel'),
              ),
          ],
        ),
      ),
    );
  }
}
