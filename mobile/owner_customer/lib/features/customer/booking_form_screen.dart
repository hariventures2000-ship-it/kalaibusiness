import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:kalai_core/kalai_core.dart';
import 'package:uuid/uuid.dart';

import 'customer_providers.dart';

/// Journey details → price check (database quote) → confirm booking → pay online if chosen.
///
/// Prices and availability are always decided by the database (`quote_trip`, `create_booking`).
/// Addresses are typed, as on the website when address search is unavailable; staff then confirm
/// the final price before anything is charged beyond the estimate.
class BookingFormScreen extends ConsumerStatefulWidget {
  const BookingFormScreen({super.key, this.vehicleId});
  final String? vehicleId;

  @override
  ConsumerState<BookingFormScreen> createState() => _BookingFormScreenState();
}

class _BookingFormScreenState extends ConsumerState<BookingFormScreen> {
  final _form = GlobalKey<FormState>();
  final _pickup = TextEditingController();
  final _drop = TextEditingController();
  final _distance = TextEditingController();
  final _requirements = TextEditingController();
  final _name = TextEditingController();
  final _phone = TextEditingController();
  final _email = TextEditingController();

  /// One id per booking attempt, so a retry after a network failure cannot create two bookings.
  String _requestId = const Uuid().v4();

  String? _vehicleId;
  TripType _tripType = TripType.oneWay;
  DateTime _start = _defaultStart();
  DateTime? _end;
  int _passengers = 1;
  int _luggage = 0;
  PaymentMethod _payment = PaymentMethod.payLater;

  Fare? _fare;
  bool _busy = false;

  static DateTime _defaultStart() {
    final t = DateTime.now().add(const Duration(days: 1));
    return DateTime(t.year, t.month, t.day, 9);
  }

  @override
  void initState() {
    super.initState();
    _vehicleId = widget.vehicleId;
    final profile = ref.read(accountProvider).value?.profile;
    _name.text = profile?.fullName ?? '';
    _phone.text = profile?.phone ?? '';
    _email.text = profile?.email ?? '';
  }

  @override
  void dispose() {
    for (final c in [_pickup, _drop, _distance, _requirements, _name, _phone, _email]) {
      c.dispose();
    }
    super.dispose();
  }

  /// Any change to the journey invalidates the price shown.
  void _changed(VoidCallback update) => setState(() {
        update();
        _fare = null;
      });

  Future<DateTime?> _pickDateTime(DateTime initial) async {
    final date = await showDatePicker(
      context: context,
      initialDate: initial,
      firstDate: DateTime.now(),
      lastDate: DateTime.now().add(const Duration(days: 365)),
    );
    if (date == null || !mounted) return null;
    final time = await showTimePicker(context: context, initialTime: TimeOfDay.fromDateTime(initial));
    if (time == null) return null;
    return DateTime(date.year, date.month, date.day, time.hour, time.minute);
  }

  /// The distance typed is pickup to drop; the charged distance follows the trip type.
  int? get _chargedKm => _tripType.chargedKm(int.tryParse(_distance.text.trim()));

  Future<void> _quote() async {
    if (!_form.currentState!.validate()) return;
    if (_vehicleId == null) {
      showMessage(context, 'Choose a vehicle', error: true);
      return;
    }
    if (_tripType.needsEnd && (_end == null || !_end!.isAfter(_start))) {
      showMessage(context, 'Choose a return time after the pickup time', error: true);
      return;
    }
    setState(() => _busy = true);
    try {
      final fare = await ref.read(customerRepositoryProvider).quote(
            vehicleId: _vehicleId!,
            tripType: _tripType,
            startsAt: _start,
            endsAt: _end,
            distanceKm: _chargedKm,
            passengers: _passengers,
          );
      if (mounted) setState(() => _fare = fare);
    } catch (e) {
      if (mounted) showMessage(context, AppFailure.from(e).message, error: true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _book() async {
    if (!_form.currentState!.validate() || _vehicleId == null) return;
    setState(() => _busy = true);
    try {
      final created = await ref.read(customerRepositoryProvider).createBooking(
            requestId: _requestId,
            vehicleId: _vehicleId!,
            tripType: _tripType,
            pickup: _pickup.text,
            drop: _drop.text,
            startsAt: _start,
            endsAt: _end,
            distanceKm: _chargedKm,
            passengers: _passengers,
            contactName: _name.text,
            contactPhone: _phone.text,
            contactEmail: _email.text,
            requirements: _requirements.text,
            paymentMethod: _payment,
            luggage: _luggage,
          );
      _requestId = const Uuid().v4();
      ref.invalidate(myBookingsProvider);
      if (!mounted) return;
      showMessage(context, 'Booking ${created.reference} sent');
      // With online payment, the booking page opens Razorpay straight away (and offers "Pay now" later).
      context.pushReplacement('/customer/booking/${created.id}${_payment == PaymentMethod.online ? '?pay=1' : ''}');
    } catch (e) {
      if (mounted) showMessage(context, AppFailure.from(e).message, error: true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final catalog = ref.watch(catalogProvider);
    final theme = Theme.of(context);
    return Scaffold(
      appBar: AppBar(title: const Text('Book a trip')),
      body: Form(
        key: _form,
        child: ListView(
          padding: const EdgeInsets.fromLTRB(16, 0, 16, 32),
          children: [
            const SectionTitle('Vehicle'),
            catalog.when(
              loading: () => const Skeleton(height: 56),
              error: (e, _) => ErrorRetry(failure: AppFailure.from(e), onRetry: () => ref.invalidate(catalogProvider)),
              data: (vehicles) => DropdownButtonFormField<String>(
                initialValue: vehicles.any((v) => v.id == _vehicleId) ? _vehicleId : null,
                isExpanded: true,
                decoration: const InputDecoration(prefixIcon: Icon(Icons.directions_car_outlined), labelText: 'Choose a vehicle'),
                items: [
                  for (final v in vehicles)
                    DropdownMenuItem(value: v.id, child: Text('${v.name} · ${v.seats} seats${v.hasAc ? ' · AC' : ''}', overflow: TextOverflow.ellipsis)),
                ],
                validator: (v) => v == null ? 'Choose a vehicle' : null,
                onChanged: (v) => _changed(() => _vehicleId = v),
              ),
            ),
            const SectionTitle('Trip type'),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                for (final t in TripType.values)
                  ChoiceChip(
                    label: Text(t.label),
                    selected: _tripType == t,
                    onSelected: (_) => _changed(() {
                      _tripType = t;
                      if (!t.needsEnd) _end = null;
                    }),
                  ),
              ],
            ),
            const SectionTitle('Journey'),
            TextFormField(
              controller: _pickup,
              textCapitalization: TextCapitalization.words,
              decoration: const InputDecoration(labelText: 'Pickup location', prefixIcon: Icon(Icons.trip_origin, color: KalaiColors.success)),
              validator: (v) => (v?.trim().length ?? 0) < 3 ? 'Enter the pickup address' : null,
              onChanged: (_) => setState(() => _fare = null),
            ),
            const SizedBox(height: 12),
            TextFormField(
              controller: _drop,
              textCapitalization: TextCapitalization.words,
              decoration: const InputDecoration(labelText: 'Destination', prefixIcon: Icon(Icons.flag_rounded, color: KalaiColors.danger)),
              validator: (v) => (v?.trim().length ?? 0) < 3 ? 'Enter the destination' : null,
              onChanged: (_) => setState(() => _fare = null),
            ),
            const SizedBox(height: 12),
            TextFormField(
              controller: _distance,
              keyboardType: TextInputType.number,
              decoration: InputDecoration(
                labelText: _tripType.chargedLegs > 1 ? 'Distance from pickup to drop in km (optional)' : 'Approximate distance in km (optional)',
                helperText: _tripType.distanceHint,
                helperMaxLines: 3,
                prefixIcon: const Icon(Icons.straighten_rounded),
              ),
              validator: (v) {
                if (v == null || v.trim().isEmpty) return null;
                final n = int.tryParse(v.trim());
                return n == null || n < 1 || n > 10000 ? 'Enter a whole number of km' : null;
              },
              onChanged: (_) => setState(() => _fare = null),
            ),
            const SectionTitle('When'),
            _DateTile(
              label: 'Pickup',
              value: _start,
              onTap: () async {
                final picked = await _pickDateTime(_start);
                if (picked != null) _changed(() => _start = picked);
              },
            ),
            if (_tripType.needsEnd) ...[
              const SizedBox(height: 8),
              _DateTile(
                label: 'Return / end',
                value: _end,
                onTap: () async {
                  final picked = await _pickDateTime(_end ?? _start.add(const Duration(hours: 8)));
                  if (picked != null) _changed(() => _end = picked);
                },
              ),
            ],
            const SectionTitle('Passengers'),
            _Stepper(label: 'Passengers', icon: Icons.groups_outlined, value: _passengers, min: 1, max: 80, onChanged: (v) => _changed(() => _passengers = v)),
            const SizedBox(height: 8),
            _Stepper(label: 'Luggage bags', icon: Icons.luggage_outlined, value: _luggage, min: 0, max: 100, onChanged: (v) => setState(() => _luggage = v)),
            const SizedBox(height: 12),
            TextFormField(
              controller: _requirements,
              maxLength: 1000,
              maxLines: 3,
              decoration: const InputDecoration(labelText: 'Anything else we should know? (optional)', alignLabelWithHint: true),
            ),
            const SectionTitle('Contact'),
            TextFormField(
              controller: _name,
              decoration: const InputDecoration(labelText: 'Name', prefixIcon: Icon(Icons.person_outline)),
              validator: (v) => (v?.trim().length ?? 0) < 2 ? 'Enter a name' : null,
            ),
            const SizedBox(height: 12),
            TextFormField(
              controller: _phone,
              keyboardType: TextInputType.phone,
              decoration: const InputDecoration(labelText: 'Phone', prefixIcon: Icon(Icons.phone_outlined)),
              validator: (v) => RegExp(r'^\+?[0-9 ().-]{7,24}$').hasMatch(v?.trim() ?? '') ? null : 'Enter a valid phone number',
            ),
            const SizedBox(height: 12),
            TextFormField(
              controller: _email,
              keyboardType: TextInputType.emailAddress,
              decoration: const InputDecoration(labelText: 'Email', prefixIcon: Icon(Icons.mail_outline)),
              validator: (v) => RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$').hasMatch(v?.trim() ?? '') ? null : 'Enter a valid email',
            ),
            const SectionTitle('Payment'),
            RadioGroup<PaymentMethod>(
              groupValue: _payment,
              onChanged: (v) => setState(() => _payment = v ?? _payment),
              child: Column(
                children: [
                  for (final m in PaymentMethod.values)
                    RadioListTile<PaymentMethod>(value: m, title: Text(m.label), contentPadding: EdgeInsets.zero),
                ],
              ),
            ),
            const SizedBox(height: 8),
            AnimatedSwitcher(
              duration: const Duration(milliseconds: 250),
              child: _fare == null
                  ? const SizedBox.shrink()
                  : Column(
                      key: ValueKey(_fare),
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        if (_chargedKm case final km? when _tripType.chargedBreakdown(km) != null)
                          Padding(
                            padding: const EdgeInsets.only(bottom: 8),
                            child: InfoRow(
                              icon: Icons.straighten_rounded,
                              label: 'Charged distance: $km km',
                              value: _tripType.chargedBreakdown(km)!,
                            ),
                          ),
                        _FareCard(fare: _fare!),
                      ],
                    ),
            ),
            const SizedBox(height: 16),
            if (_fare == null)
              FilledButton.icon(
                onPressed: _busy ? null : _quote,
                icon: _busy ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2.4)) : const Icon(Icons.price_check_rounded),
                label: const Text('Check availability & price'),
              )
            else
              FilledButton.icon(
                onPressed: _busy ? null : _book,
                icon: _busy ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2.4)) : const Icon(Icons.check_circle_outline),
                label: Text(_payment == PaymentMethod.online ? 'Book and pay' : 'Confirm booking'),
              ),
            const SizedBox(height: 8),
            Text(
              'Your booking is checked again by our system and confirmed by Kalai Travels.',
              textAlign: TextAlign.center,
              style: theme.textTheme.bodySmall?.copyWith(color: theme.hintColor),
            ),
          ],
        ),
      ),
    );
  }
}

class _DateTile extends StatelessWidget {
  const _DateTile({required this.label, required this.value, required this.onTap});
  final String label;
  final DateTime? value;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: ListTile(
        leading: const Icon(Icons.event_rounded),
        title: Text(label),
        subtitle: Text(value == null ? 'Choose date and time' : '${Fmt.date(value)} · ${Fmt.time(value)}'),
        trailing: const Icon(Icons.edit_calendar_outlined),
        onTap: onTap,
      ),
    );
  }
}

class _Stepper extends StatelessWidget {
  const _Stepper({required this.label, required this.icon, required this.value, required this.min, required this.max, required this.onChanged});
  final String label;
  final IconData icon;
  final int value;
  final int min;
  final int max;
  final ValueChanged<int> onChanged;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
        child: Row(
          children: [
            Icon(icon),
            const SizedBox(width: 12),
            Expanded(child: Text(label)),
            IconButton(tooltip: 'Fewer $label', onPressed: value > min ? () => onChanged(value - 1) : null, icon: const Icon(Icons.remove_circle_outline)),
            SizedBox(width: 32, child: Text('$value', textAlign: TextAlign.center, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16))),
            IconButton(tooltip: 'More $label', onPressed: value < max ? () => onChanged(value + 1) : null, icon: const Icon(Icons.add_circle_outline)),
          ],
        ),
      ),
    );
  }
}

class _FareCard extends StatelessWidget {
  const _FareCard({required this.fare});
  final Fare fare;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(children: [
              const Icon(Icons.check_circle, color: KalaiColors.success),
              const SizedBox(width: 8),
              Text('Available', style: theme.textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w800, color: KalaiColors.success)),
            ]),
            const Divider(height: 24),
            if (fare.isManual)
              const Text('This trip needs a custom quote. Book now and Kalai Travels will confirm the price before you pay.')
            else ...[
              for (final line in fare.lines)
                Padding(
                  padding: const EdgeInsets.symmetric(vertical: 3),
                  child: Row(children: [Expanded(child: Text(line.title)), Text(Fmt.money(line.amount))]),
                ),
              const Divider(height: 20),
              Row(children: [
                Expanded(child: Text('Estimated total', style: theme.textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w800))),
                Text(Fmt.money(fare.total), style: theme.textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w900, color: theme.colorScheme.primary)),
              ]),
              if (fare.tollAtActual || fare.parkingAtActual)
                Padding(
                  padding: const EdgeInsets.only(top: 8),
                  child: Text('Tolls and parking are charged at actuals.', style: theme.textTheme.bodySmall?.copyWith(color: theme.hintColor)),
                ),
            ],
          ],
        ),
      ),
    );
  }
}
