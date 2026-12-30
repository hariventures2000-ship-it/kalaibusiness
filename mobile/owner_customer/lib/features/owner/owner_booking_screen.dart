import 'package:flutter/material.dart';
import 'package:kalai_core/kalai_core.dart';

import '../common/launch.dart';
import '../common/map_view.dart';
import 'owner_providers.dart';

/// One booking, with every owner action. Each action is an existing database function that
/// checks the owner's role and the booking's state itself, so the website sees the same result at once.
class OwnerBookingScreen extends ConsumerWidget {
  const OwnerBookingScreen({super.key, required this.bookingId});
  final String bookingId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final details = ref.watch(ownerBookingProvider(bookingId));
    return Scaffold(
      appBar: AppBar(title: Text(details.value?.booking.reference ?? 'Booking')),
      body: RefreshIndicator(
        onRefresh: () => ref.refresh(ownerBookingProvider(bookingId).future),
        child: AsyncView(
          value: details,
          onRetry: () => ref.invalidate(ownerBookingProvider(bookingId)),
          data: (d) => _Body(details: d),
        ),
      ),
    );
  }
}

class _Body extends ConsumerWidget {
  const _Body({required this.details});
  final OwnerBookingDetails details;

  void _refresh(WidgetRef ref) {
    ref.invalidate(ownerBookingProvider(details.booking.id));
    ref.invalidate(ownerBookingsProvider);
    ref.invalidate(ownerDashboardProvider);
  }

  Future<void> _do(BuildContext context, WidgetRef ref, Future<void> Function() action, String success) async {
    await runAction(context, action, success: success);
    _refresh(ref);
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final b = details.booking;
    final a = details.assignment;
    final repo = ref.read(ownerRepositoryProvider);
    final theme = Theme.of(context);
    final s = b.status;

    final actions = <Widget>[
      if (s == BookingStatus.pending)
        FilledButton.icon(
          onPressed: () => _do(context, ref, () => repo.confirm(b.id), 'Booking confirmed'),
          icon: const Icon(Icons.check_circle_outline),
          label: const Text('Confirm booking'),
        ),
      if (s == BookingStatus.pending || s == BookingStatus.awaitingPayment || s == BookingStatus.paymentFailed)
        OutlinedButton.icon(
          style: OutlinedButton.styleFrom(foregroundColor: KalaiColors.danger),
          onPressed: () async {
            final reason = await askReason(context, title: 'Reject booking?', action: 'Reject');
            if (reason != null && context.mounted) await _do(context, ref, () => repo.reject(b.id, reason), 'Booking rejected');
          },
          icon: const Icon(Icons.block),
          label: const Text('Reject'),
        ),
      if ({BookingStatus.confirmed, BookingStatus.vehicleAssigned, BookingStatus.driverAssigned, BookingStatus.driverAccepted}.contains(s))
        FilledButton.icon(
          onPressed: () => _assign(context, ref),
          icon: const Icon(Icons.assignment_ind_outlined),
          label: Text(a == null ? 'Assign vehicle & driver' : 'Change vehicle / driver'),
        ),
      if (s == BookingStatus.cancellationRequested) ...[
        FilledButton.icon(
          style: FilledButton.styleFrom(backgroundColor: KalaiColors.danger),
          onPressed: () async {
            final reason = await askReason(context, title: 'Approve cancellation?', action: 'Cancel booking', required: false);
            if (reason != null && context.mounted) await _do(context, ref, () => repo.cancel(b.id, reason), 'Booking cancelled');
          },
          icon: const Icon(Icons.cancel_outlined),
          label: const Text('Approve cancellation'),
        ),
        OutlinedButton.icon(
          onPressed: () async {
            final note = await askReason(context, title: 'Keep the booking?', hint: 'Note to the customer', action: 'Decline request');
            if (note != null && context.mounted) await _do(context, ref, () => repo.declineCancellation(b.id, note), 'Request declined');
          },
          icon: const Icon(Icons.undo),
          label: const Text('Decline request'),
        ),
      ],
      if (!s.isClosed && s != BookingStatus.cancellationRequested && s != BookingStatus.pending)
        OutlinedButton.icon(
          style: OutlinedButton.styleFrom(foregroundColor: KalaiColors.danger),
          onPressed: () async {
            final reason = await askReason(context, title: 'Cancel this booking?', action: 'Cancel booking');
            if (reason != null && context.mounted) await _do(context, ref, () => repo.cancel(b.id, reason), 'Booking cancelled');
          },
          icon: const Icon(Icons.cancel_outlined),
          label: const Text('Cancel booking'),
        ),
    ];

    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 4, 16, 32),
      children: [
        Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(children: [
                Expanded(child: Text(b.vehicleName, style: theme.textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800))),
                StatusChip(s),
              ]),
              const Divider(height: 24),
              InfoRow(
                icon: Icons.person_outline,
                label: 'Customer',
                value: '${b.contactName} · ${b.contactPhone}',
                trailing: IconButton(tooltip: 'Call customer', onPressed: () => callNumber(context, b.contactPhone), icon: const Icon(Icons.call_outlined)),
              ),
              InfoRow(icon: Icons.mail_outline, label: 'Email', value: b.contactEmail),
              InfoRow(icon: Icons.trip_origin, label: 'Pickup', value: b.pickup),
              for (final stop in b.stops) InfoRow(icon: Icons.more_vert, label: 'Stop', value: stop),
              InfoRow(icon: Icons.flag_rounded, label: 'Destination', value: b.drop),
              InfoRow(icon: Icons.event_rounded, label: 'Pickup time', value: '${Fmt.date(b.startsAt)} · ${Fmt.time(b.startsAt)}'),
              InfoRow(
                icon: Icons.alt_route_rounded,
                label: 'Trip',
                value: '${b.tripType.label} · ${b.passengers} pax${b.distanceKm != null ? ' · ${b.distanceKm} km' : ''}',
              ),
              if (b.requirements != null && b.requirements!.isNotEmpty) InfoRow(icon: Icons.notes_rounded, label: 'Requirements', value: b.requirements!),
            ]),
          ),
        ),
        const SizedBox(height: 12),
        for (final w in actions) Padding(padding: const EdgeInsets.only(bottom: 8), child: w),
        const SectionTitle('Assignment'),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: a == null
                ? const Text('No vehicle or driver assigned yet.')
                : Column(children: [
                    InfoRow(icon: Icons.directions_car_filled_rounded, label: 'Vehicle', value: '${a.vehicleName ?? ''}${a.registration != null ? ' · ${a.registration}' : ''}'),
                    InfoRow(
                      icon: Icons.badge_outlined,
                      label: 'Driver',
                      value: a.driverName ?? 'Not assigned',
                      trailing: a.driverPhone == null
                          ? null
                          : IconButton(tooltip: 'Call driver', onPressed: () => callNumber(context, a.driverPhone), icon: const Icon(Icons.call_outlined)),
                    ),
                  ]),
          ),
        ),
        if (s.isTrackable || s == BookingStatus.driverAssigned) ...[
          const SectionTitle('Live position'),
          _TripMap(bookingId: b.id),
          if (s == BookingStatus.driverAccepted || s == BookingStatus.driverEnRoute)
            Padding(
              padding: const EdgeInsets.only(top: 8),
              child: OutlinedButton.icon(
                onPressed: () => _do(context, ref, () => repo.setTrackingOverride(b.id, true), 'The customer can follow the driver now'),
                icon: const Icon(Icons.share_location_outlined),
                label: const Text('Let the customer follow now'),
              ),
            ),
        ],
        const SectionTitle('Payment'),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              _Row('Estimate', Fmt.money(b.estimatedTotal)),
              _Row('Final fare', b.finalFare == null ? 'Not set' : Fmt.money(b.finalFare)),
              _Row('Paid', Fmt.money(details.payment.paid)),
              if (details.payment.refunded > 0) _Row('Refunded', Fmt.money(details.payment.refunded)),
              _Row('Status', '${b.paymentStatus.label} · ${b.paymentMethod.label}'),
              const SizedBox(height: 8),
              Wrap(spacing: 8, runSpacing: 8, children: [
                if (!s.isClosed)
                  OutlinedButton.icon(
                    onPressed: () async {
                      final amount = await _askAmount(context, 'Set final fare', b.price);
                      if (amount != null && context.mounted) await _do(context, ref, () => repo.setFinalFare(b.id, amount), 'Fare saved');
                    },
                    icon: const Icon(Icons.price_change_outlined),
                    label: const Text('Final fare'),
                  ),
                if (s != BookingStatus.cancelled && s != BookingStatus.rejected)
                  OutlinedButton.icon(
                    onPressed: () async {
                      final amount = await _askAmount(context, 'Record cash payment', null);
                      if (amount != null && context.mounted) await _do(context, ref, () => repo.recordCash(b.id, amount, 'Recorded in the app'), 'Payment recorded');
                    },
                    icon: const Icon(Icons.payments_outlined),
                    label: const Text('Cash received'),
                  ),
              ]),
            ]),
          ),
        ),
        const SectionTitle('History'),
        Card(
          child: Column(children: [
            for (final h in details.history)
              ListTile(
                dense: true,
                leading: Icon(Icons.circle, size: 12, color: StatusChip.colorOf(h.status)),
                title: Text(h.status.label, style: const TextStyle(fontWeight: FontWeight.w600)),
                subtitle: h.note == null ? null : Text(h.note!),
                trailing: Text(Fmt.dateTime(h.at), style: theme.textTheme.bodySmall),
              ),
            if (details.history.isEmpty) const ListTile(title: Text('No changes yet')),
          ]),
        ),
        const SizedBox(height: 8),
        TextButton.icon(
          onPressed: () async {
            final note = await askReason(context, title: 'Add an internal note', hint: 'Note', action: 'Save');
            if (note != null && context.mounted) await _do(context, ref, () => repo.addNote(b.id, note), 'Note added');
          },
          icon: const Icon(Icons.note_add_outlined),
          label: const Text('Add note'),
        ),
      ],
    );
  }

  Future<double?> _askAmount(BuildContext context, String title, double? initial) async {
    final ctrl = TextEditingController(text: initial == null ? '' : initial.toStringAsFixed(0));
    final text = await showDialog<String>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text(title),
        content: TextField(
          controller: ctrl,
          autofocus: true,
          keyboardType: const TextInputType.numberWithOptions(decimal: true),
          decoration: const InputDecoration(prefixText: '₹ ', labelText: 'Amount'),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context), child: const Text('Back')),
          FilledButton(onPressed: () => Navigator.pop(context, ctrl.text), child: const Text('Save')),
        ],
      ),
    );
    final amount = double.tryParse(text?.trim() ?? '');
    return amount == null || amount < 0 ? null : amount;
  }

  Future<void> _assign(BuildContext context, WidgetRef ref) async {
    final picked = await showModalBottomSheet<({String vehicle, String? driver})>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (_) => _AssignSheet(initialVehicle: details.assignment?.vehicleId ?? details.booking.vehicleId, initialDriver: details.assignment?.driverId),
    );
    if (picked == null || !context.mounted) return;
    await _do(
      context,
      ref,
      () => ref.read(ownerRepositoryProvider).assign(details.booking.id, vehicleId: picked.vehicle, driverId: picked.driver),
      'Assigned',
    );
  }
}

class _Row extends StatelessWidget {
  const _Row(this.label, this.value);
  final String label;
  final String value;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 4),
        child: Row(children: [
          Expanded(child: Text(label, style: TextStyle(color: Theme.of(context).hintColor))),
          Flexible(child: Text(value, textAlign: TextAlign.end, style: const TextStyle(fontWeight: FontWeight.w700))),
        ]),
      );
}

class _TripMap extends ConsumerWidget {
  const _TripMap({required this.bookingId});
  final String bookingId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final tracking = ref.watch(ownerTripTrackingProvider(bookingId));
    return SizedBox(
      height: 240,
      child: ClipRRect(
        borderRadius: BorderRadius.circular(16),
        child: AsyncView(
          value: tracking,
          loading: const Skeleton(height: 240),
          onRetry: () => ref.invalidate(ownerTripTrackingProvider(bookingId)),
          data: (t) => Stack(children: [
            Positioned.fill(
              child: KalaiMap(pins: [
                if (t.pickupPoint != null) MapPin(point: t.pickupPoint!, kind: MapPinKind.pickup, label: 'Pickup'),
                if (t.dropPoint != null) MapPin(point: t.dropPoint!, kind: MapPinKind.drop, label: 'Drop'),
                if (t.location != null) MapPin(point: (t.location!.lat, t.location!.lng), kind: MapPinKind.vehicle, label: 'Vehicle', stale: !t.isFresh),
              ]),
            ),
            Positioned(
              left: 8,
              top: 8,
              child: Pill(
                label: t.location == null ? 'No GPS yet' : 'GPS ${Fmt.ago(t.location!.at)}',
                color: t.isFresh ? KalaiColors.success : Colors.grey,
              ),
            ),
          ]),
        ),
      ),
    );
  }
}

/// Picks a vehicle and an optional driver. The database refuses unsuitable or busy choices.
class _AssignSheet extends ConsumerStatefulWidget {
  const _AssignSheet({required this.initialVehicle, this.initialDriver});
  final String initialVehicle;
  final String? initialDriver;

  @override
  ConsumerState<_AssignSheet> createState() => _AssignSheetState();
}

class _AssignSheetState extends ConsumerState<_AssignSheet> {
  late String? _vehicle = widget.initialVehicle;
  late String? _driver = widget.initialDriver;

  @override
  Widget build(BuildContext context) {
    final vehicles = ref.watch(fleetVehiclesProvider);
    final drivers = ref.watch(fleetDriversProvider);
    return Padding(
      padding: EdgeInsets.fromLTRB(20, 0, 20, MediaQuery.viewInsetsOf(context).bottom + 20),
      child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Text('Assign', style: Theme.of(context).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800)),
        const SizedBox(height: 16),
        vehicles.when(
          loading: () => const Skeleton(height: 56),
          error: (e, _) => Text(AppFailure.from(e).message),
          data: (list) {
            final usable = list.where((v) => v.isActive).toList();
            return DropdownButtonFormField<String>(
              initialValue: usable.any((v) => v.id == _vehicle) ? _vehicle : null,
              isExpanded: true,
              decoration: const InputDecoration(labelText: 'Vehicle', prefixIcon: Icon(Icons.directions_car_outlined)),
              items: [for (final v in usable) DropdownMenuItem(value: v.id, child: Text('${v.name}${v.registration != null ? ' · ${v.registration}' : ''}'))],
              onChanged: (v) => setState(() => _vehicle = v),
            );
          },
        ),
        const SizedBox(height: 12),
        drivers.when(
          loading: () => const Skeleton(height: 56),
          error: (e, _) => Text(AppFailure.from(e).message),
          data: (list) {
            final usable = list.where((d) => d.canWork).toList();
            return DropdownButtonFormField<String?>(
              initialValue: usable.any((d) => d.id == _driver) ? _driver : null,
              isExpanded: true,
              decoration: const InputDecoration(labelText: 'Driver (optional)', prefixIcon: Icon(Icons.badge_outlined)),
              items: [
                const DropdownMenuItem<String?>(value: null, child: Text('No driver yet')),
                for (final d in usable) DropdownMenuItem<String?>(value: d.id, child: Text('${d.fullName} · ${d.phone}')),
              ],
              onChanged: (v) => setState(() => _driver = v),
            );
          },
        ),
        const SizedBox(height: 20),
        FilledButton(
          onPressed: _vehicle == null ? null : () => Navigator.pop(context, (vehicle: _vehicle!, driver: _driver)),
          child: const Text('Assign'),
        ),
      ]),
    );
  }
}
