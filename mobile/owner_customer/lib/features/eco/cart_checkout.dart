import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:kalai_core/kalai_core.dart';
import 'package:uuid/uuid.dart';

import 'eco_payment.dart';
import 'eco_providers.dart';
import 'eco_widgets.dart';

/// The saved cart. Every price, discount, delivery charge and tax comes from the database.
class EcoCartScreen extends ConsumerStatefulWidget {
  const EcoCartScreen({super.key});

  @override
  ConsumerState<EcoCartScreen> createState() => _EcoCartScreenState();
}

class _EcoCartScreenState extends ConsumerState<EcoCartScreen> {
  String? _busyLine;

  Future<void> _set(EcoQuoteLine line, int quantity) async {
    setState(() => _busyLine = line.variantId);
    await runAction(context, () => ref.read(ecoRepositoryProvider).setCart(line.variantId, quantity));
    ref.invalidate(ecoCartProvider);
    if (mounted) setState(() => _busyLine = null);
  }

  @override
  Widget build(BuildContext context) {
    final cart = ref.watch(ecoCartProvider);
    return Scaffold(
      appBar: AppBar(title: const Text('Your cart')),
      body: AsyncView(
        value: cart,
        onRetry: () => ref.invalidate(ecoCartProvider),
        data: (quote) {
          if (quote == null || quote.isEmpty) {
            return EmptyState(
              icon: Icons.shopping_bag_outlined,
              title: 'Your cart is empty',
              message: 'Browse Kalai Eco Plates and add what you need.',
              action: FilledButton(onPressed: () => context.pop(), child: const Text('Continue shopping')),
            );
          }
          return ListView(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 120),
            children: [
              if (!quote.storeEnabled)
                const Card(child: ListTile(leading: Icon(Icons.store_mall_directory_outlined), title: Text('The store is closed for orders right now.'))),
              for (final line in quote.lines)
                Card(
                  child: Padding(
                    padding: const EdgeInsets.all(12),
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        SizedBox(width: 72, height: 72, child: EcoImage(line.imagePath, radius: 12)),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(line.productName ?? 'Item', style: const TextStyle(fontWeight: FontWeight.w700)),
                              if (line.variantName != null) Text(line.variantName!, style: Theme.of(context).textTheme.bodySmall),
                              if (line.issueText != null)
                                Text(line.issueText!, style: const TextStyle(color: KalaiColors.danger, fontWeight: FontWeight.w600)),
                              const SizedBox(height: 6),
                              Row(
                                children: [
                                  IconButton.outlined(
                                    visualDensity: VisualDensity.compact,
                                    tooltip: line.quantity <= 1 ? 'Remove' : 'Less',
                                    onPressed: _busyLine != null ? null : () => _set(line, line.quantity - 1),
                                    icon: Icon(line.quantity <= 1 ? Icons.delete_outline : Icons.remove, size: 18),
                                  ),
                                  SizedBox(width: 40, child: Text('${line.quantity}', textAlign: TextAlign.center)),
                                  IconButton.outlined(
                                    visualDensity: VisualDensity.compact,
                                    tooltip: 'More',
                                    onPressed: _busyLine != null ? null : () => _set(line, line.quantity + 1),
                                    icon: const Icon(Icons.add, size: 18),
                                  ),
                                  const Spacer(),
                                  Text(Fmt.money(line.lineTotal), style: const TextStyle(fontWeight: FontWeight.w800)),
                                ],
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              const SizedBox(height: 8),
              _Totals(quote: quote),
              if (quote.freeShippingThreshold != null && quote.shipping > 0)
                Padding(
                  padding: const EdgeInsets.only(top: 8),
                  child: Text('Free delivery on orders over ${Fmt.money(quote.freeShippingThreshold)}.', style: Theme.of(context).textTheme.bodySmall),
                ),
            ],
          );
        },
      ),
      bottomNavigationBar: cart.value == null || cart.value!.isEmpty
          ? null
          : SafeArea(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(16, 8, 16, 12),
                child: FilledButton(
                  style: FilledButton.styleFrom(backgroundColor: Business.ecoPlates.color, minimumSize: const Size.fromHeight(52)),
                  onPressed: cart.value!.hasIssues || !cart.value!.storeEnabled ? null : () => context.push('/customer/checkout'),
                  child: Text(cart.value!.hasIssues ? 'Fix the items above to continue' : 'Checkout · ${Fmt.money(cart.value!.total)}'),
                ),
              ),
            ),
    );
  }
}

class _Totals extends StatelessWidget {
  const _Totals({required this.quote});
  final EcoQuote quote;

  @override
  Widget build(BuildContext context) {
    Widget row(String label, String value, {bool bold = false}) => Padding(
          padding: const EdgeInsets.symmetric(vertical: 3),
          child: Row(children: [
            Expanded(child: Text(label, style: bold ? const TextStyle(fontWeight: FontWeight.w800) : null)),
            Text(value, style: bold ? const TextStyle(fontWeight: FontWeight.w800, fontSize: 17) : null),
          ]),
        );
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          children: [
            row('Subtotal', Fmt.money(quote.subtotal)),
            if (quote.discount > 0) row('Discount', '− ${Fmt.money(quote.discount)}'),
            row('Delivery', quote.shipping == 0 ? 'Free' : Fmt.money(quote.shipping)),
            if (!quote.pricesIncludeGst) row('GST', Fmt.money(quote.taxTotal)),
            const Divider(),
            row('Total', Fmt.money(quote.total), bold: true),
            if (quote.pricesIncludeGst && quote.taxTotal > 0)
              Align(
                alignment: Alignment.centerRight,
                child: Text('Includes GST of ${Fmt.money(quote.taxTotal)}', style: Theme.of(context).textTheme.bodySmall),
              ),
          ],
        ),
      ),
    );
  }
}

/// Address, payment method and coupon, then the database places the order (`eco_place_order`).
class EcoCheckoutScreen extends ConsumerStatefulWidget {
  const EcoCheckoutScreen({super.key});

  @override
  ConsumerState<EcoCheckoutScreen> createState() => _EcoCheckoutScreenState();
}

class _EcoCheckoutScreenState extends ConsumerState<EcoCheckoutScreen> {
  final _requestId = const Uuid().v4();
  final _coupon = TextEditingController();
  final _notes = TextEditingController();
  String? _addressId;
  String _method = 'online';
  String? _appliedCoupon;
  EcoQuote? _quote;
  bool _busy = false;

  @override
  void dispose() {
    _coupon.dispose();
    _notes.dispose();
    super.dispose();
  }

  /// Re-prices for the chosen address's pincode and coupon, so delivery and COD are right.
  Future<void> _price(List<EcoAddress> addresses) async {
    final address = addresses.where((a) => a.id == _addressId).firstOrNull;
    try {
      final q = await ref.read(ecoRepositoryProvider).cart(coupon: _appliedCoupon, pincode: address?.postalCode);
      if (!mounted) return;
      setState(() {
        _quote = q;
        if (!q.onlineAvailable && q.codAvailable) _method = 'cod';
        if (_method == 'cod' && !q.codAvailable) _method = 'online';
      });
    } catch (e) {
      if (mounted) showMessage(context, AppFailure.from(e).message, error: true);
    }
  }

  Future<void> _place() async {
    final addressId = _addressId;
    if (addressId == null) return showMessage(context, AppFailure.messages['ADDRESS_REQUIRED']!, error: true);
    setState(() => _busy = true);
    try {
      final order = await ref.read(ecoRepositoryProvider).placeOrder(
            requestId: _requestId,
            addressId: addressId,
            method: _method,
            coupon: _appliedCoupon,
            notes: _notes.text.trim().isEmpty ? null : _notes.text.trim(),
          );
      ref.invalidate(ecoCartProvider);
      ref.invalidate(myEcoOrdersProvider);
      if (!mounted) return;
      if (_method == 'online' && order.status == 'pending_payment') {
        await EcoPayment.of(ref).pay(context, order.orderId);
      } else {
        showMessage(context, 'Order ${order.number} placed. Thank you!');
      }
      if (mounted) context.pushReplacement('/customer/order/${order.orderId}');
    } catch (e) {
      if (mounted) showMessage(context, AppFailure.from(e).message, error: true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final addresses = ref.watch(ecoAddressesProvider);
    final theme = Theme.of(context);
    return Scaffold(
      appBar: AppBar(title: const Text('Checkout')),
      body: AsyncView(
        value: addresses,
        onRetry: () => ref.invalidate(ecoAddressesProvider),
        data: (list) {
          if (_addressId == null && list.isNotEmpty) {
            _addressId = (list.where((a) => a.isDefault).firstOrNull ?? list.first).id;
            WidgetsBinding.instance.addPostFrameCallback((_) => _price(list));
          } else if (_quote == null && list.isEmpty) {
            WidgetsBinding.instance.addPostFrameCallback((_) => _price(list));
          }
          final q = _quote;
          return ListView(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 120),
            children: [
              SectionTitle(
                'Delivery address',
                trailing: TextButton.icon(
                  onPressed: () async {
                    final id = await showAddressForm(context, ref);
                    if (id != null) {
                      setState(() => _addressId = id);
                      final fresh = await ref.refresh(ecoAddressesProvider.future);
                      await _price(fresh);
                    }
                  },
                  icon: const Icon(Icons.add_location_alt_outlined),
                  label: const Text('Add'),
                ),
              ),
              if (list.isEmpty) const Card(child: ListTile(leading: Icon(Icons.location_off_outlined), title: Text('Add a delivery address to continue'))),
              RadioGroup<String>(
                groupValue: _addressId,
                onChanged: (v) {
                  setState(() => _addressId = v);
                  _price(list);
                },
                child: Column(
                  children: [
                    for (final a in list)
                      Card(
                        child: RadioListTile<String>(
                          value: a.id!,
                          title: Text('${a.fullName} · ${a.phone}'),
                          subtitle: Text(a.oneLine),
                        ),
                      ),
                  ],
                ),
              ),
              if (q != null && !q.deliverable)
                const Padding(
                  padding: EdgeInsets.only(top: 6),
                  child: Text('We do not deliver to this pincode yet.', style: TextStyle(color: KalaiColors.danger, fontWeight: FontWeight.w600)),
                ),
              const SectionTitle('Payment'),
              RadioGroup<String>(
                groupValue: _method,
                onChanged: (v) => setState(() => _method = v ?? _method),
                child: Card(
                  child: Column(
                    children: [
                      RadioListTile<String>(
                        value: 'online',
                        enabled: q?.onlineAvailable ?? true,
                        title: const Text('Pay online'),
                        subtitle: const Text('UPI, cards and net banking with Razorpay'),
                      ),
                      RadioListTile<String>(
                        value: 'cod',
                        enabled: q?.codAvailable ?? false,
                        title: const Text('Cash on delivery'),
                        subtitle: Text(q?.codAvailable ?? false ? 'Pay when it arrives' : 'Not available for this order'),
                      ),
                    ],
                  ),
                ),
              ),
              const SectionTitle('Coupon'),
              Row(
                children: [
                  Expanded(
                    child: TextField(
                      controller: _coupon,
                      textCapitalization: TextCapitalization.characters,
                      decoration: InputDecoration(hintText: 'Coupon code', errorText: q?.couponError == null ? null : AppFailure(q!.couponError!).message),
                    ),
                  ),
                  const SizedBox(width: 8),
                  FilledButton.tonal(
                    onPressed: () {
                      setState(() => _appliedCoupon = _coupon.text.trim().isEmpty ? null : _coupon.text.trim());
                      _price(list);
                    },
                    child: const Text('Apply'),
                  ),
                ],
              ),
              const SectionTitle('Note for the store (optional)'),
              TextField(controller: _notes, maxLength: 500, maxLines: 2, decoration: const InputDecoration(hintText: 'Delivery instructions')),
              if (q != null) ...[
                _Totals(quote: q),
                Text('Usually delivered in about ${q.deliveryDays} days.', style: theme.textTheme.bodySmall),
              ],
            ],
          );
        },
      ),
      bottomNavigationBar: SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 8, 16, 12),
          child: FilledButton(
            style: FilledButton.styleFrom(backgroundColor: Business.ecoPlates.color, minimumSize: const Size.fromHeight(52)),
            onPressed: _busy || _quote == null || _addressId == null || !(_quote?.deliverable ?? false) || (_quote?.hasIssues ?? true) ? null : _place,
            child: _busy
                ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2.4, color: Colors.white))
                : Text(_method == 'online' ? 'Place order and pay · ${Fmt.money(_quote?.total)}' : 'Place order · ${Fmt.money(_quote?.total)}'),
          ),
        ),
      ),
    );
  }
}

/// Add or edit a delivery address. Returns its id when saved. The database checks every field.
Future<String?> showAddressForm(BuildContext context, WidgetRef ref, {EcoAddress? existing}) {
  final form = GlobalKey<FormState>();
  final profile = ref.read(accountProvider).value?.profile;
  final name = TextEditingController(text: existing?.fullName ?? profile?.fullName ?? '');
  final phone = TextEditingController(text: existing?.phone ?? profile?.phone ?? '');
  final line1 = TextEditingController(text: existing?.line1 ?? '');
  final line2 = TextEditingController(text: existing?.line2 ?? '');
  final city = TextEditingController(text: existing?.city ?? '');
  final district = TextEditingController(text: existing?.district ?? '');
  final state = TextEditingController(text: existing?.state ?? 'Tamil Nadu');
  final pin = TextEditingController(text: existing?.postalCode ?? '');
  var isDefault = existing?.isDefault ?? false;
  var saving = false;

  String? need(String? v, int min) => (v ?? '').trim().length < min ? 'Required' : null;

  return showModalBottomSheet<String>(
    context: context,
    isScrollControlled: true,
    showDragHandle: true,
    builder: (context) => StatefulBuilder(
      builder: (context, setState) => Padding(
        padding: EdgeInsets.fromLTRB(16, 0, 16, MediaQuery.viewInsetsOf(context).bottom + 16),
        child: Form(
          key: form,
          child: SingleChildScrollView(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(existing == null ? 'New address' : 'Edit address', style: Theme.of(context).textTheme.titleLarge),
                const SizedBox(height: 12),
                TextFormField(controller: name, decoration: const InputDecoration(labelText: 'Full name'), validator: (v) => need(v, 2)),
                const SizedBox(height: 10),
                TextFormField(
                  controller: phone,
                  keyboardType: TextInputType.phone,
                  decoration: const InputDecoration(labelText: 'Phone'),
                  validator: (v) => RegExp(r'^\+?[0-9 ().-]{7,24}$').hasMatch(v?.trim() ?? '') ? null : 'Enter a valid phone number',
                ),
                const SizedBox(height: 10),
                TextFormField(controller: line1, decoration: const InputDecoration(labelText: 'House, street'), validator: (v) => need(v, 3)),
                const SizedBox(height: 10),
                TextFormField(controller: line2, decoration: const InputDecoration(labelText: 'Area, landmark (optional)')),
                const SizedBox(height: 10),
                Row(children: [
                  Expanded(child: TextFormField(controller: city, decoration: const InputDecoration(labelText: 'City'), validator: (v) => need(v, 2))),
                  const SizedBox(width: 10),
                  Expanded(child: TextFormField(controller: district, decoration: const InputDecoration(labelText: 'District'))),
                ]),
                const SizedBox(height: 10),
                Row(children: [
                  Expanded(child: TextFormField(controller: state, decoration: const InputDecoration(labelText: 'State'), validator: (v) => need(v, 2))),
                  const SizedBox(width: 10),
                  Expanded(
                    child: TextFormField(
                      controller: pin,
                      keyboardType: TextInputType.number,
                      decoration: const InputDecoration(labelText: 'Pincode'),
                      validator: (v) => RegExp(r'^[1-9][0-9]{5}$').hasMatch(v?.trim() ?? '') ? null : '6 digits',
                    ),
                  ),
                ]),
                SwitchListTile(
                  contentPadding: EdgeInsets.zero,
                  value: isDefault,
                  onChanged: (v) => setState(() => isDefault = v),
                  title: const Text('Use as my default address'),
                ),
                FilledButton(
                  onPressed: saving
                      ? null
                      : () async {
                          if (!form.currentState!.validate()) return;
                          setState(() => saving = true);
                          try {
                            final id = await ref.read(ecoRepositoryProvider).saveAddress(EcoAddress(
                                  id: existing?.id,
                                  fullName: name.text,
                                  phone: phone.text,
                                  line1: line1.text,
                                  line2: line2.text,
                                  city: city.text,
                                  district: district.text,
                                  state: state.text,
                                  postalCode: pin.text,
                                  isDefault: isDefault,
                                ));
                            ref.invalidate(ecoAddressesProvider);
                            if (context.mounted) Navigator.pop(context, id);
                          } catch (e) {
                            setState(() => saving = false);
                            if (context.mounted) showMessage(context, AppFailure.from(e).message, error: true);
                          }
                        },
                  child: const Text('Save address'),
                ),
              ],
            ),
          ),
        ),
      ),
    ),
  );
}

/// Saved addresses, from the account screen.
class EcoAddressesScreen extends ConsumerWidget {
  const EcoAddressesScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final addresses = ref.watch(ecoAddressesProvider);
    return Scaffold(
      appBar: AppBar(title: const Text('Delivery addresses')),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () => showAddressForm(context, ref),
        icon: const Icon(Icons.add_location_alt_outlined),
        label: const Text('Add address'),
      ),
      body: AsyncView(
        value: addresses,
        onRetry: () => ref.invalidate(ecoAddressesProvider),
        data: (list) => list.isEmpty
            ? const EmptyState(icon: Icons.location_off_outlined, title: 'No saved addresses')
            : ListView(
                padding: const EdgeInsets.fromLTRB(16, 8, 16, 100),
                children: [
                  for (final a in list)
                    Card(
                      child: ListTile(
                        title: Text('${a.fullName}${a.isDefault ? ' · Default' : ''}'),
                        subtitle: Text('${a.oneLine}\n${a.phone}'),
                        isThreeLine: true,
                        onTap: () => showAddressForm(context, ref, existing: a),
                        trailing: IconButton(
                          tooltip: 'Delete',
                          icon: const Icon(Icons.delete_outline),
                          onPressed: () async {
                            if (await confirmAction(context, title: 'Delete this address?', action: 'Delete', danger: true) && context.mounted) {
                              await runAction(context, () => ref.read(ecoRepositoryProvider).deleteAddress(a.id!));
                              ref.invalidate(ecoAddressesProvider);
                            }
                          },
                        ),
                      ),
                    ),
                ],
              ),
      ),
    );
  }
}
