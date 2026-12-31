import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:kalai_core/kalai_core.dart';

import '../common/launch.dart';
import 'customer_providers.dart';
import 'payment_flow.dart';

class BookingDetailScreen extends ConsumerStatefulWidget {
  const BookingDetailScreen({super.key, required this.bookingId, this.autoPay = false});
  final String bookingId;
  final bool autoPay;

  @override
  ConsumerState<BookingDetailScreen> createState() => _BookingDetailScreenState();
}

class _BookingDetailScreenState extends ConsumerState<BookingDetailScreen> {
  bool _paying = false;

  @override
  void initState() {
    super.initState();
    if (widget.autoPay) WidgetsBinding.instance.addPostFrameCallback((_) => _pay());
  }

  Future<void> _pay() async {
    if (_paying) return;
    setState(() => _paying = true);
    await PaymentFlow.of(ref).pay(context, widget.bookingId);
    if (mounted) setState(() => _paying = false);
  }

  Future<void> _cancel(BookingDetails d) async {
    final repo = ref.read(customerRepositoryProvider);
    final quote = d.cancellation;
    if (quote.action == 'cancel') {
      final fee = quote.fee ?? 0;
      final reason = await askReason(
        context,
        title: 'Cancel this booking?',
        hint: fee > 0 ? 'Reason (a fee of ${Fmt.money(fee)} applies)' : 'Reason (optional)',
        action: 'Cancel booking',
        required: false,
      );
      if (reason == null || !mounted) return;
      await runAction(context, () => repo.cancel(widget.bookingId, reason), success: 'Booking cancelled');
    } else if (quote.action == 'request') {
      final reason = await askReason(context, title: 'Ask to cancel', hint: 'Why do you need to cancel?', action: 'Send request');
      if (reason == null || !mounted) return;
      await runAction(context, () => repo.requestCancellation(widget.bookingId, reason), success: 'Request sent to Kalai Travels');
    }
    ref.invalidate(bookingDetailsProvider(widget.bookingId));
    ref.invalidate(myBookingsProvider);
  }

  @override
  Widget build(BuildContext context) {
    final details = ref.watch(bookingDetailsProvider(widget.bookingId));
    return Scaffold(
      appBar: AppBar(title: Text(details.value?.booking.reference ?? 'Booking')),
      body: RefreshIndicator(
        onRefresh: () => ref.refresh(bookingDetailsProvider(widget.bookingId).future),
        child: AsyncView(
          value: details,
          onRetry: () => ref.invalidate(bookingDetailsProvider(widget.bookingId)),
          data: (d) => _body(context, d),
        ),
      ),
    );
  }

  Widget _body(BuildContext context, BookingDetails d) {
    final b = d.booking;
    final theme = Theme.of(context);
    final canTrack = b.status.isTrackable;
    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 4, 16, 32),
      children: [
        Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(children: [
                  Expanded(child: Text(b.vehicleName, style: theme.textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800))),
                  StatusChip(b.status),
                ]),
                if (b.statusNote != null && b.statusNote!.isNotEmpty) ...[
                  const SizedBox(height: 8),
                  Text(b.statusNote!, style: theme.textTheme.bodyMedium?.copyWith(color: theme.hintColor)),
                ],
                const Divider(height: 24),
                InfoRow(icon: Icons.trip_origin, label: 'Pickup', value: b.pickup),
                for (final stop in b.stops) InfoRow(icon: Icons.more_vert, label: 'Stop', value: stop),
                InfoRow(icon: Icons.flag_rounded, label: 'Destination', value: b.drop),
                InfoRow(icon: Icons.event_rounded, label: 'Pickup time', value: '${Fmt.date(b.startsAt)} · ${Fmt.time(b.startsAt)}'),
                if (b.endsAt != null && b.tripType.needsEnd)
                  InfoRow(icon: Icons.event_available_rounded, label: 'Ends', value: '${Fmt.date(b.endsAt)} · ${Fmt.time(b.endsAt)}'),
                InfoRow(icon: Icons.alt_route_rounded, label: 'Trip', value: '${b.tripType.label} · ${b.passengers} passenger${b.passengers == 1 ? '' : 's'}'),
                if (b.distanceKm case final km?)
                  InfoRow(
                    icon: Icons.straighten_rounded,
                    label: 'Distance charged',
                    value: [
                      '$km km',
                      if (!b.createdAt.isBefore(b.tripType.chargedLegsSince)) ?b.tripType.chargedBreakdown(km),
                    ].join('\n'),
                  ),
                if (b.requirements != null && b.requirements!.isNotEmpty) InfoRow(icon: Icons.notes_rounded, label: 'Requirements', value: b.requirements!),
              ],
            ),
          ),
        ),
        if (canTrack) ...[
          const SizedBox(height: 12),
          FilledButton.icon(
            onPressed: () => context.push('/customer/booking/${b.id}/track'),
            icon: const Icon(Icons.my_location_rounded),
            label: const Text('Track vehicle'),
          ),
        ],
        const SectionTitle('Driver & vehicle'),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: d.contact == null || (d.contact!.vehicleName == null && !d.contact!.hasDriver)
                ? const Text('Kalai Travels will assign your vehicle and driver after confirming the booking. You will be notified.')
                : Column(children: [
                    if (d.contact!.vehicleName != null)
                      InfoRow(icon: Icons.directions_car_filled_rounded, label: 'Vehicle', value: '${d.contact!.vehicleName}${d.contact!.registration != null ? ' · ${d.contact!.registration}' : ''}'),
                    if (d.contact!.hasDriver)
                      InfoRow(
                        icon: Icons.person_pin_rounded,
                        label: 'Driver',
                        value: d.contact!.driverName!,
                        trailing: d.contact!.driverPhone == null
                            ? null
                            : IconButton.filledTonal(
                                tooltip: 'Call driver',
                                onPressed: () => callNumber(context, d.contact!.driverPhone),
                                icon: const Icon(Icons.call_rounded),
                              ),
                      ),
                  ]),
          ),
        ),
        const SectionTitle('Payment'),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                _MoneyRow('Price', d.payment.price == null ? 'To be confirmed' : Fmt.money(d.payment.price)),
                _MoneyRow('Paid', Fmt.money(d.payment.paid)),
                if (d.payment.refunded > 0) _MoneyRow('Refunded', Fmt.money(d.payment.refunded)),
                _MoneyRow('Status', b.paymentStatus.label),
                _MoneyRow('Method', b.paymentMethod.label),
                if (d.payment.canPayOnline) ...[
                  const SizedBox(height: 12),
                  FilledButton.icon(
                    onPressed: _paying ? null : _pay,
                    icon: _paying ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2.4)) : const Icon(Icons.lock_rounded),
                    label: Text('Pay ${Fmt.money(d.payment.dueOnline)} securely'),
                  ),
                ],
              ],
            ),
          ),
        ),
        if (d.history.isNotEmpty) ...[
          const SectionTitle('Timeline'),
          Card(
            child: Padding(
              padding: const EdgeInsets.symmetric(vertical: 8),
              child: Column(children: [
                for (final h in d.history)
                  ListTile(
                    dense: true,
                    leading: Icon(Icons.circle, size: 12, color: StatusChip.colorOf(h.status)),
                    title: Text(h.status.label, style: const TextStyle(fontWeight: FontWeight.w600)),
                    subtitle: h.note == null ? null : Text(h.note!),
                    trailing: Text(Fmt.dateTime(h.at), style: theme.textTheme.bodySmall),
                  ),
              ]),
            ),
          ),
        ],
        if (d.cancellation.action != 'none') ...[
          const SizedBox(height: 20),
          OutlinedButton.icon(
            style: OutlinedButton.styleFrom(foregroundColor: KalaiColors.danger),
            onPressed: () => _cancel(d),
            icon: const Icon(Icons.cancel_outlined),
            label: Text(d.cancellation.action == 'cancel' ? 'Cancel booking' : 'Ask to cancel'),
          ),
        ],
      ],
    );
  }
}

class _MoneyRow extends StatelessWidget {
  const _MoneyRow(this.label, this.value);
  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Row(children: [
        Expanded(child: Text(label, style: TextStyle(color: Theme.of(context).hintColor))),
        Text(value, style: const TextStyle(fontWeight: FontWeight.w700)),
      ]),
    );
  }
}
