import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:kalai_core/kalai_core.dart';

import '../common/launch.dart';
import '../common/map_view.dart';
import '../common/notifications_screen.dart';
import '../common/side_menu.dart';
import '../customer/customer_shell.dart' show BookingCard;
import 'owner_enquiries.dart';
import 'owner_store.dart';
import 'owner_providers.dart';

/// The owner (super admin) area, laid out like the admin website: a side menu grouped by business,
/// with a bottom bar for the five sections used most.
class OwnerShell extends ConsumerStatefulWidget {
  const OwnerShell({super.key});

  @override
  ConsumerState<OwnerShell> createState() => _OwnerShellState();
}

class _OwnerShellState extends ConsumerState<OwnerShell> {
  final _scaffold = GlobalKey<ScaffoldState>();
  int _section = 0;
  OwnerBookingFilter _bookingFilter = OwnerBookingFilter.needsAction;

  void _go(int section) => setState(() => _section = section);

  void _openBookings(OwnerBookingFilter filter) => setState(() {
        _bookingFilter = filter;
        _section = 1;
      });

  @override
  Widget build(BuildContext context) {
    final unread = ref.watch(unreadCountProvider).value ?? 0;
    return Scaffold(
      key: _scaffold,
      drawer: SideMenu(
        current: _section,
        onSection: _go,
        caption: 'Owner',
        footer: 'Products, prices, coupons, refunds, new drivers and vehicles, and website content are managed on the admin website.',
        groups: [
          const [MenuEntry(Icons.dashboard_outlined, 'Overview', section: 0)],
          [
            MenuEntry(Business.travels.icon, 'Travel bookings', section: 1, color: Business.travels.color),
            const MenuEntry(Icons.map_outlined, 'Live tracking', section: 2),
            const MenuEntry(Icons.local_shipping_outlined, 'Drivers and vehicles', route: '/owner/fleet'),
            const MenuEntry(Icons.people_alt_outlined, 'Customers', route: '/owner/customers'),
          ],
          [
            MenuEntry(Business.ecoPlates.icon, 'Eco Plates orders', section: 3, color: Business.ecoPlates.color),
            const MenuEntry(Icons.inventory_rounded, 'Stock', route: '/owner/stock'),
          ],
          [
            MenuEntry(Business.construction.icon, 'Enquiries and quotations', section: 4, color: Business.construction.color),
          ],
          [
            const MenuEntry(Icons.insights_outlined, 'Reports', route: '/owner/reports'),
            MenuEntry(Icons.notifications_none_rounded, 'Notifications', route: '/notifications', badge: unread),
            const MenuEntry(Icons.settings_outlined, 'Settings', route: '/owner/settings'),
          ],
        ],
      ),
      body: MenuScope(
        open: () => _scaffold.currentState?.openDrawer(),
        child: IndexedStack(
          index: _section,
          children: [
            OverviewTab(
              onOpenBookings: _openBookings,
              onOpenLive: () => _go(2),
              onOpenStore: () => _go(3),
              onOpenEnquiries: () => _go(4),
            ),
            BookingsTab(key: ValueKey(_bookingFilter), initialFilter: _bookingFilter),
            const LiveTab(),
            const StoreTab(),
            const EnquiriesTab(),
          ],
        ),
      ),
      bottomNavigationBar: CompactNavBar(
        selected: _section,
        onSelected: _go,
        items: const [
          CompactNavItem(Icons.dashboard_outlined, Icons.dashboard_rounded, 'Overview'),
          CompactNavItem(Icons.directions_car_outlined, Icons.directions_car_filled_rounded, 'Bookings'),
          CompactNavItem(Icons.map_outlined, Icons.map_rounded, 'Live'),
          CompactNavItem(Icons.eco_outlined, Icons.eco_rounded, 'Eco Plates'),
          CompactNavItem(Icons.forum_outlined, Icons.forum_rounded, 'Enquiries'),
        ],
      ),
    );
  }
}

// ============================================================== overview

class OverviewTab extends ConsumerWidget {
  const OverviewTab({super.key, required this.onOpenBookings, required this.onOpenLive, required this.onOpenStore, required this.onOpenEnquiries});
  final ValueChanged<OwnerBookingFilter> onOpenBookings;
  final VoidCallback onOpenLive;
  final VoidCallback onOpenStore;
  final VoidCallback onOpenEnquiries;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final dashboard = ref.watch(ownerDashboardProvider);
    final live = ref.watch(trackingOverviewProvider).value;
    final name = ref.watch(accountProvider).value?.profile.displayName.split(' ').first ?? 'Owner';
    return RefreshIndicator(
      onRefresh: () async {
        ref.invalidate(trackingOverviewProvider);
        ref.invalidate(ownerDashboardProvider);
        ref.invalidate(ecoDashboardProvider);
        ref.invalidate(ownerEnquiriesProvider);
        await ref.read(ownerDashboardProvider.future);
      },
      child: CustomScrollView(
        slivers: [
          SliverToBoxAdapter(
            child: BrandHeader(
              leading: menuButton(context, color: Colors.white),
              subtitle: 'Kalai Agency · Owner',
              title: 'Hello, $name',
              trailing: const NotificationBell(color: Colors.white),
              child: dashboard.value == null
                  ? null
                  : _MoneyStrip(money: dashboard.value!.money),
            ),
          ),
          SliverPadding(
            padding: const EdgeInsets.fromLTRB(16, 0, 16, 24),
            sliver: SliverToBoxAdapter(
              child: AsyncView(
                value: dashboard,
                onRetry: () => ref.invalidate(ownerDashboardProvider),
                loading: const SizedBox(height: 400, child: SkeletonList(count: 4)),
                data: (d) => Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    BusinessesStrip(onOpenBookings: () => onOpenBookings(OwnerBookingFilter.needsAction), onOpenStore: onOpenStore, onOpenEnquiries: onOpenEnquiries),
                    if (live != null && live.alerts.isNotEmpty) ...[
                      const SectionTitle('Alerts'),
                      for (final a in live.alerts.take(4))
                        Card(
                          child: ListTile(
                            dense: true,
                            leading: Icon(a.isHigh ? Icons.warning_amber_rounded : Icons.info_outline,
                                color: a.isHigh ? KalaiColors.danger : KalaiColors.warning),
                            title: Text(a.text),
                            subtitle: a.at == null ? null : Text(Fmt.ago(a.at)),
                            onTap: onOpenLive,
                          ),
                        ),
                    ],
                    const SectionTitle('Bookings'),
                    _Grid(children: [
                      StatTile(label: 'Total bookings', value: '${d.bookings.total}', icon: Icons.receipt_long, onTap: () => onOpenBookings(OwnerBookingFilter.all)),
                      StatTile(label: 'Pending', value: '${d.bookings.pending}', icon: Icons.hourglass_top_rounded, color: KalaiColors.warning, onTap: () => onOpenBookings(OwnerBookingFilter.needsAction)),
                      StatTile(label: 'Confirmed', value: '${d.bookings.confirmed}', icon: Icons.verified_outlined, onTap: () => onOpenBookings(OwnerBookingFilter.upcoming)),
                      StatTile(label: 'Active trips', value: '${d.bookings.active}', icon: Icons.route_rounded, color: const Color(0xFF0EA5E9), onTap: () => onOpenBookings(OwnerBookingFilter.active)),
                      StatTile(label: 'Completed', value: '${d.bookings.completed}', icon: Icons.task_alt_rounded, color: KalaiColors.success, onTap: () => onOpenBookings(OwnerBookingFilter.completed)),
                      StatTile(label: 'Cancelled', value: '${d.bookings.cancelled}', icon: Icons.cancel_outlined, color: KalaiColors.danger, onTap: () => onOpenBookings(OwnerBookingFilter.cancelled)),
                    ]),
                    if (d.bookings.cancellationRequested > 0 || d.bookings.awaitingPayment > 0) ...[
                      const SizedBox(height: 12),
                      if (d.bookings.cancellationRequested > 0)
                        _ActionBanner(
                          text: '${d.bookings.cancellationRequested} cancellation request(s) to decide',
                          onTap: () => onOpenBookings(OwnerBookingFilter.needsAction),
                        ),
                      if (d.bookings.awaitingPayment > 0)
                        _ActionBanner(
                          text: '${d.bookings.awaitingPayment} booking(s) waiting for online payment',
                          onTap: () => onOpenBookings(OwnerBookingFilter.awaitingPayment),
                        ),
                    ],
                    const SectionTitle('Fleet & drivers'),
                    _Grid(children: [
                      StatTile(label: 'Available vehicles', value: '${d.activeVehicles}', icon: Icons.directions_car_filled_outlined),
                      StatTile(label: 'Active drivers', value: '${d.activeDrivers}', icon: Icons.badge_outlined),
                      StatTile(label: 'On duty now', value: live == null ? '—' : '${live.onDuty}', icon: Icons.wifi_tethering_rounded, color: KalaiColors.success, onTap: onOpenLive),
                      StatTile(label: 'Available now', value: live == null ? '—' : '${live.available}', icon: Icons.event_available_rounded, onTap: onOpenLive),
                      StatTile(label: 'On a trip', value: live == null ? '—' : '${live.onTrip}', icon: Icons.near_me_rounded, color: const Color(0xFF0EA5E9), onTap: onOpenLive),
                      StatTile(label: 'Drivers to verify', value: '${d.driversToVerify}', icon: Icons.pending_actions_rounded, color: KalaiColors.warning),
                    ]),
                    const SectionTitle('Revenue · last 6 months'),
                    _RevenueChart(months: d.months),
                  ],
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _Grid extends StatelessWidget {
  const _Grid({required this.children});
  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    final columns = MediaQuery.sizeOf(context).width > 600 ? 3 : 2;
    return GridView.count(
      crossAxisCount: columns,
      shrinkWrap: true,
      physics: const NeverScrollableScrollPhysics(),
      mainAxisSpacing: 10,
      crossAxisSpacing: 10,
      childAspectRatio: 1.45,
      children: children,
    );
  }
}

class _MoneyStrip extends StatelessWidget {
  const _MoneyStrip({required this.money});
  final MoneySummary money;

  @override
  Widget build(BuildContext context) {
    Widget cell(String label, String value) => Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            FittedBox(fit: BoxFit.scaleDown, child: Text(value, style: const TextStyle(color: Colors.white, fontSize: 20, fontWeight: FontWeight.w800))),
            Text(label, style: const TextStyle(color: Colors.white70, fontSize: 12)),
          ]),
        );
    return Row(children: [
      cell('Collected', Fmt.compactMoney(money.captured)),
      cell('Online', Fmt.compactMoney(money.capturedOnline)),
      cell('Due', Fmt.compactMoney(money.pendingAmount)),
      cell('Refunded', Fmt.compactMoney(money.refunded)),
    ]);
  }
}

class _ActionBanner extends StatelessWidget {
  const _ActionBanner({required this.text, required this.onTap});
  final String text;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: Material(
        color: KalaiColors.warning.withValues(alpha: 0.14),
        borderRadius: BorderRadius.circular(14),
        child: ListTile(
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
          leading: const Icon(Icons.priority_high_rounded, color: KalaiColors.warning),
          title: Text(text, style: const TextStyle(fontWeight: FontWeight.w600)),
          trailing: const Icon(Icons.chevron_right),
          onTap: onTap,
        ),
      ),
    );
  }
}

/// A simple bar chart of money collected per month, drawn with widgets.
class _RevenueChart extends StatelessWidget {
  const _RevenueChart({required this.months});
  final List<MonthPoint> months;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    if (months.isEmpty) return const Card(child: Padding(padding: EdgeInsets.all(16), child: Text('No payments yet.')));
    final shown = months.length > 6 ? months.sublist(months.length - 6) : months;
    final top = shown.map((m) => m.captured).fold<double>(0, (a, b) => b > a ? b : a);
    return Card(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(12, 16, 12, 12),
        child: SizedBox(
          height: 170,
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.end,
            children: [
              for (final m in shown)
                Expanded(
                  child: Semantics(
                    label: '${m.month}: ${Fmt.money(m.captured)}, ${m.bookings} bookings',
                    child: Column(
                      mainAxisAlignment: MainAxisAlignment.end,
                      children: [
                        FittedBox(child: Text(Fmt.compactMoney(m.captured), style: theme.textTheme.labelSmall)),
                        const SizedBox(height: 4),
                        TweenAnimationBuilder<double>(
                          tween: Tween(begin: 0, end: top <= 0 ? 0 : m.captured / top),
                          duration: const Duration(milliseconds: 700),
                          curve: Curves.easeOutCubic,
                          builder: (_, v, _) => Container(
                            height: 4 + 110 * v,
                            margin: const EdgeInsets.symmetric(horizontal: 6),
                            decoration: BoxDecoration(
                              gradient: const LinearGradient(colors: [KalaiColors.violet, KalaiColors.cyan], begin: Alignment.bottomCenter, end: Alignment.topCenter),
                              borderRadius: BorderRadius.circular(8),
                            ),
                          ),
                        ),
                        const SizedBox(height: 6),
                        Text(m.month.length >= 7 ? m.month.substring(5) : m.month, style: theme.textTheme.labelSmall),
                      ],
                    ),
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }
}

// ============================================================== bookings

class BookingsTab extends ConsumerStatefulWidget {
  const BookingsTab({super.key, this.initialFilter = OwnerBookingFilter.needsAction});
  final OwnerBookingFilter initialFilter;

  @override
  ConsumerState<BookingsTab> createState() => _BookingsTabState();
}

class _BookingsTabState extends ConsumerState<BookingsTab> {
  late OwnerBookingFilter _filter = widget.initialFilter;
  String _search = '';
  final _searchCtrl = TextEditingController();

  @override
  void dispose() {
    _searchCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final query = (filter: _filter, search: _search);
    final bookings = ref.watch(ownerBookingsProvider(query));
    return Scaffold(
      appBar: AppBar(leading: menuButton(context), title: const Text('Travel bookings'), actions: const [NotificationBell()]),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
            child: TextField(
              controller: _searchCtrl,
              textInputAction: TextInputAction.search,
              decoration: InputDecoration(
                hintText: 'Search reference, name, phone, place',
                prefixIcon: const Icon(Icons.search),
                suffixIcon: _search.isEmpty
                    ? null
                    : IconButton(
                        tooltip: 'Clear search',
                        onPressed: () => setState(() {
                          _searchCtrl.clear();
                          _search = '';
                        }),
                        icon: const Icon(Icons.close),
                      ),
              ),
              onSubmitted: (v) => setState(() => _search = v.trim()),
            ),
          ),
          SizedBox(
            height: 44,
            child: ListView.separated(
              padding: const EdgeInsets.symmetric(horizontal: 16),
              scrollDirection: Axis.horizontal,
              itemCount: OwnerBookingFilter.values.length,
              separatorBuilder: (_, _) => const SizedBox(width: 8),
              itemBuilder: (_, i) {
                final f = OwnerBookingFilter.values[i];
                return ChoiceChip(label: Text(f.label), selected: _filter == f, onSelected: (_) => setState(() => _filter = f));
              },
            ),
          ),
          Expanded(
            child: RefreshIndicator(
              onRefresh: () => ref.refresh(ownerBookingsProvider(query).future),
              child: AsyncView(
                value: bookings,
                onRetry: () => ref.invalidate(ownerBookingsProvider(query)),
                data: (list) => list.isEmpty
                    ? ListView(children: const [SizedBox(height: 80), EmptyState(icon: Icons.inbox_outlined, title: 'Nothing here')])
                    : ListView.separated(
                        padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
                        itemCount: list.length,
                        separatorBuilder: (_, _) => const SizedBox(height: 10),
                        itemBuilder: (_, i) => BookingCard(booking: list[i], basePath: '/owner/booking'),
                      ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

// ============================================================== live map

class LiveTab extends ConsumerStatefulWidget {
  const LiveTab({super.key});

  @override
  ConsumerState<LiveTab> createState() => _LiveTabState();
}

class _LiveTabState extends ConsumerState<LiveTab> {
  String? _selected;

  @override
  Widget build(BuildContext context) {
    final overview = ref.watch(trackingOverviewProvider);
    return Scaffold(
      appBar: AppBar(
        leading: menuButton(context),
        title: const Text('Live tracking'),
        actions: [IconButton(tooltip: 'Refresh', onPressed: () => ref.invalidate(trackingOverviewProvider), icon: const Icon(Icons.refresh))],
      ),
      body: AsyncView(
        value: overview,
        onRetry: () => ref.invalidate(trackingOverviewProvider),
        data: (o) {
          final located = o.drivers.where((d) => d.location != null && d.onDuty).toList();
          final pins = [
            for (final d in located)
              MapPin(
                point: (d.location!.lat, d.location!.lng),
                kind: MapPinKind.vehicle,
                label: d.registration ?? d.name,
                stale: d.freshness != 'fresh',
                onTap: () => setState(() => _selected = d.id),
              ),
          ];
          final selected = o.drivers.where((d) => d.id == _selected).firstOrNull;
          return Column(
            children: [
              if (!o.enabled)
                const MaterialBanner(content: Text('Location tracking is switched off in settings.'), actions: [SizedBox.shrink()]),
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
                child: Row(children: [
                  Pill(label: '${o.onDuty} on duty', color: KalaiColors.success),
                  const SizedBox(width: 6),
                  Pill(label: '${o.onTrip} on trip', color: const Color(0xFF0EA5E9)),
                  const SizedBox(width: 6),
                  Pill(label: '${o.offline} offline', color: Colors.grey),
                ]),
              ),
              Expanded(
                flex: 5,
                child: ClipRRect(
                  borderRadius: BorderRadius.circular(20),
                  child: Padding(padding: const EdgeInsets.symmetric(horizontal: 12), child: ClipRRect(borderRadius: BorderRadius.circular(20), child: KalaiMap(pins: pins))),
                ),
              ),
              if (selected != null) Padding(padding: const EdgeInsets.fromLTRB(12, 8, 12, 0), child: _DriverCard(driver: selected, onClose: () => setState(() => _selected = null))),
              Expanded(
                flex: 4,
                child: o.drivers.isEmpty
                    ? const EmptyState(icon: Icons.badge_outlined, title: 'No active drivers', message: 'Approved drivers appear here.')
                    : ListView.separated(
                        padding: const EdgeInsets.all(12),
                        itemCount: o.drivers.length,
                        separatorBuilder: (_, _) => const SizedBox(height: 8),
                        itemBuilder: (_, i) {
                          final d = o.drivers[i];
                          return Card(
                            child: ListTile(
                              selected: d.id == _selected,
                              leading: _StateDot(state: d.state, freshness: d.freshness),
                              title: Text(d.name, style: const TextStyle(fontWeight: FontWeight.w700)),
                              subtitle: Text([
                                d.registration ?? d.vehicleName ?? 'No vehicle',
                                if (d.tripReference != null) '${d.tripReference} · ${d.tripStatus?.label ?? ''}',
                                d.location == null ? 'No location' : 'GPS ${Fmt.ago(d.location!.at)}',
                              ].join('\n')),
                              isThreeLine: true,
                              trailing: d.phone == null
                                  ? null
                                  : IconButton(tooltip: 'Call ${d.name}', onPressed: () => callNumber(context, d.phone), icon: const Icon(Icons.call_outlined)),
                              onTap: () => setState(() => _selected = d.id),
                            ),
                          );
                        },
                      ),
              ),
            ],
          );
        },
      ),
    );
  }
}

class _StateDot extends StatelessWidget {
  const _StateDot({required this.state, required this.freshness});
  final String state;
  final String freshness;

  @override
  Widget build(BuildContext context) {
    final color = switch (state) {
      'on_trip' => const Color(0xFF0EA5E9),
      'assigned' => KalaiColors.violet,
      'available' => KalaiColors.success,
      _ => Colors.grey,
    };
    return Semantics(
      label: '${state.replaceAll('_', ' ')}, location $freshness',
      child: CircleAvatar(
        backgroundColor: color.withValues(alpha: 0.15),
        child: Icon(state == 'offline' ? Icons.wifi_off_rounded : Icons.directions_car_filled_rounded, color: color),
      ),
    );
  }
}

class _DriverCard extends StatelessWidget {
  const _DriverCard({required this.driver, required this.onClose});
  final LiveDriver driver;
  final VoidCallback onClose;

  @override
  Widget build(BuildContext context) {
    final d = driver;
    final theme = Theme.of(context);
    return Card(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 8, 8, 12),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            Expanded(child: Text(d.name, style: theme.textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w800))),
            Pill(label: Fmt.titleCase(d.state), color: KalaiColors.violet),
            IconButton(tooltip: 'Close', onPressed: onClose, icon: const Icon(Icons.close)),
          ]),
          Text([d.vehicleName, d.registration].whereType<String>().join(' · '), style: theme.textTheme.bodySmall),
          if (d.location != null)
            Text(
              'Last GPS ${Fmt.ago(d.location!.at)}${d.location!.speedKmh != null ? ' · ${d.location!.speedKmh!.round()} km/h' : ''}'
              '${d.location!.accuracy != null ? ' · ±${d.location!.accuracy!.round()} m' : ''}',
              style: theme.textTheme.bodySmall,
            ),
          if (d.tripReference != null) ...[
            const SizedBox(height: 6),
            Text('${d.tripReference}: ${d.tripPickup ?? ''} → ${d.tripDrop ?? ''}', maxLines: 2, overflow: TextOverflow.ellipsis),
          ],
          const SizedBox(height: 8),
          Wrap(spacing: 8, children: [
            if (d.phone != null) FilledButton.tonalIcon(onPressed: () => callNumber(context, d.phone), icon: const Icon(Icons.call), label: const Text('Call')),
            if (d.tripId != null)
              OutlinedButton.icon(onPressed: () => context.push('/owner/booking/${d.tripId}'), icon: const Icon(Icons.receipt_long), label: const Text('Trip')),
          ]),
        ]),
      ),
    );
  }
}

// ============================================================== fleet

class FleetTab extends ConsumerWidget {
  const FleetTab({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return DefaultTabController(
      length: 2,
      child: Scaffold(
        appBar: AppBar(
          title: const Text('Fleet'),
          bottom: const TabBar(tabs: [Tab(text: 'Drivers'), Tab(text: 'Vehicles')]),
        ),
        body: const TabBarView(children: [_DriversList(), _VehiclesList()]),
        floatingActionButton: Builder(
          builder: (context) => FloatingActionButton.extended(
            onPressed: () => _addDriver(context, ref),
            icon: const Icon(Icons.person_add_alt_1_rounded),
            label: const Text('Add driver'),
          ),
        ),
      ),
    );
  }
}

/// The admin site's "New driver" form: name, phone, email (needed for the app account) and code.
Future<void> _addDriver(BuildContext context, WidgetRef ref) async {
  final name = TextEditingController();
  final phone = TextEditingController();
  final email = TextEditingController();
  final code = TextEditingController();
  final saved = await showModalBottomSheet<bool>(
    context: context,
    isScrollControlled: true,
    showDragHandle: true,
    builder: (context) => Padding(
      padding: EdgeInsets.fromLTRB(20, 0, 20, MediaQuery.viewInsetsOf(context).bottom + 20),
      child: SingleChildScrollView(
        child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Text('Add driver', style: Theme.of(context).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800)),
          const SizedBox(height: 6),
          Text(
            "Use the email the driver signs in with. If they already registered in the Kalai Business app or with Google, "
            "use that same email, then tap 'Link app account'.",
            style: Theme.of(context).textTheme.bodySmall,
          ),
          const SizedBox(height: 14),
          TextField(controller: name, textCapitalization: TextCapitalization.words, decoration: const InputDecoration(labelText: 'Full name')),
          const SizedBox(height: 10),
          TextField(controller: phone, keyboardType: TextInputType.phone, decoration: const InputDecoration(labelText: 'Phone')),
          const SizedBox(height: 10),
          TextField(controller: email, keyboardType: TextInputType.emailAddress, decoration: const InputDecoration(labelText: 'Email')),
          const SizedBox(height: 10),
          TextField(controller: code, decoration: const InputDecoration(labelText: 'Employee code (optional)')),
          const SizedBox(height: 16),
          FilledButton(
            onPressed: () async {
              final ok = await runAction(
                context,
                () => ref.read(driverAdminRepositoryProvider).addDriver(fullName: name.text, phone: phone.text, email: email.text, employeeCode: code.text),
                success: 'Driver added',
              );
              if (ok && context.mounted) Navigator.pop(context, true);
            },
            child: const Text('Save driver'),
          ),
        ]),
      ),
    ),
  );
  if (saved == true) ref.invalidate(fleetDriversProvider);
}

/// Gives a driver an app account: links the driver's email (`POST /api/mobile/drivers/link`).
Future<void> _linkAccount(BuildContext context, WidgetRef ref, FleetDriver d) async {
  if (d.email == null || d.email!.isEmpty) {
    showMessage(context, "Add the driver's email on the admin website first.", error: true);
    return;
  }
  final go = await confirmAction(
    context,
    title: 'Link ${d.email} as a driver?',
    message: 'If this email already has an account (for example registered in the Kalai Business app or with Google), '
        'it becomes a driver account at once and then signs in to Kalai Driver. It can no longer be used as a customer account. '
        'If no account uses this email yet, an invitation email is sent to set a password.',
    action: 'Link account',
  );
  if (!go || !context.mounted) return;
  var invited = false;
  final ok = await runAction(context, () async => invited = await ref.read(driverAdminRepositoryProvider).linkAccount(d.id));
  if (!ok || !context.mounted) return;
  ref.invalidate(fleetDriversProvider);
  showMessage(context, invited ? 'Invitation sent to ${d.email}.' : '${d.fullName} can now sign in to Kalai Driver.');
}

class _DriversList extends ConsumerWidget {
  const _DriversList();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final drivers = ref.watch(fleetDriversProvider);
    return RefreshIndicator(
      onRefresh: () => ref.refresh(fleetDriversProvider.future),
      child: AsyncView(
        value: drivers,
        onRetry: () => ref.invalidate(fleetDriversProvider),
        data: (list) => list.isEmpty
            ? ListView(children: const [
                SizedBox(height: 80),
                EmptyState(icon: Icons.badge_outlined, title: 'No drivers yet', message: "Tap 'Add driver', then 'Link app account'. They then sign in to Kalai Driver."),
              ])
            : ListView.separated(
                padding: const EdgeInsets.all(16),
                itemCount: list.length,
                separatorBuilder: (_, _) => const SizedBox(height: 8),
                itemBuilder: (context, i) {
                  final d = list[i];
                  return Card(
                    child: ListTile(
                      leading: CircleAvatar(child: Text(d.fullName.isEmpty ? '?' : d.fullName[0].toUpperCase())),
                      title: Text(d.fullName, style: const TextStyle(fontWeight: FontWeight.w700)),
                      subtitle: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text('${d.phone}${d.employeeCode != null ? ' · ${d.employeeCode}' : ''}'),
                          if (d.hasAccount)
                            const Text('Has a driver app account', style: TextStyle(color: KalaiColors.success))
                          else
                            Align(
                              alignment: Alignment.centerLeft,
                              child: TextButton.icon(
                                style: TextButton.styleFrom(padding: EdgeInsets.zero, visualDensity: VisualDensity.compact),
                                onPressed: () => _linkAccount(context, ref, d),
                                icon: const Icon(Icons.link_rounded, size: 18),
                                label: const Text('Link app account'),
                              ),
                            ),
                        ],
                      ),
                      trailing: PopupMenuButton<DriverStatus>(
                        tooltip: 'Change status',
                        onSelected: (s) async {
                          final reason = s == DriverStatus.active
                              ? ''
                              : await askReason(context, title: 'Set ${d.fullName} to ${s.label.toLowerCase()}?', action: 'Save', required: false);
                          if (reason == null || !context.mounted) return;
                          await runAction(context, () => ref.read(ownerRepositoryProvider).setDriverStatus(d.id, s, reason), success: 'Driver updated');
                          ref.invalidate(fleetDriversProvider);
                        },
                        itemBuilder: (_) => [
                          for (final s in [DriverStatus.active, DriverStatus.inactive, DriverStatus.suspended])
                            PopupMenuItem(value: s, enabled: s != d.status, child: Text(s.label)),
                        ],
                        child: Pill(label: d.status.label, color: d.canWork ? KalaiColors.success : KalaiColors.warning),
                      ),
                      onTap: () => callNumber(context, d.phone),
                    ),
                  );
                },
              ),
      ),
    );
  }
}

class _VehiclesList extends ConsumerWidget {
  const _VehiclesList();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final vehicles = ref.watch(fleetVehiclesProvider);
    return RefreshIndicator(
      onRefresh: () => ref.refresh(fleetVehiclesProvider.future),
      child: AsyncView(
        value: vehicles,
        onRetry: () => ref.invalidate(fleetVehiclesProvider),
        data: (list) => list.isEmpty
            ? ListView(children: const [SizedBox(height: 80), EmptyState(icon: Icons.directions_car_outlined, title: 'No vehicles yet')])
            : ListView.separated(
                padding: const EdgeInsets.all(16),
                itemCount: list.length,
                separatorBuilder: (_, _) => const SizedBox(height: 8),
                itemBuilder: (context, i) {
                  final v = list[i];
                  return Card(
                    child: ListTile(
                      leading: const CircleAvatar(child: Icon(Icons.directions_car_filled_rounded)),
                      title: Text(v.name, style: const TextStyle(fontWeight: FontWeight.w700)),
                      subtitle: Text([v.registration, v.category, '${v.seats} seats', if (v.hasAc) 'AC'].whereType<String>().join(' · ')),
                      trailing: PopupMenuButton<String>(
                        tooltip: 'Change status',
                        onSelected: (s) async {
                          await runAction(context, () => ref.read(ownerRepositoryProvider).setVehicleStatus(v.id, s), success: 'Vehicle updated');
                          ref.invalidate(fleetVehiclesProvider);
                        },
                        itemBuilder: (_) => [
                          for (final s in const ['active', 'maintenance', 'unavailable', 'inactive'])
                            PopupMenuItem(value: s, enabled: s != v.status, child: Text(Fmt.titleCase(s))),
                        ],
                        child: Pill(label: Fmt.titleCase(v.status), color: v.isActive ? KalaiColors.success : KalaiColors.warning),
                      ),
                    ),
                  );
                },
              ),
      ),
    );
  }
}

// ============================================================== all three businesses

/// One card per business, so the owner sees what needs attention everywhere at a glance.
class BusinessesStrip extends ConsumerWidget {
  const BusinessesStrip({super.key, required this.onOpenBookings, required this.onOpenStore, required this.onOpenEnquiries});
  final VoidCallback onOpenBookings;
  final VoidCallback onOpenStore;
  final VoidCallback onOpenEnquiries;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final travel = ref.watch(ownerDashboardProvider).value;
    final eco = ref.watch(ecoDashboardProvider).value;
    final enquiries = ref.watch(ownerEnquiriesProvider((null, 'new'))).value;
    final construction = enquiries?.where((e) => e.business == Business.construction).length;

    Widget card(Business b, String main, String sub, VoidCallback onTap) => Expanded(
          child: Card(
            margin: const EdgeInsets.symmetric(horizontal: 4),
            child: InkWell(
              borderRadius: BorderRadius.circular(20),
              onTap: onTap,
              child: Padding(
                padding: const EdgeInsets.all(12),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Icon(b.icon, color: b.color),
                    const SizedBox(height: 8),
                    Text(main, style: Theme.of(context).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800)),
                    Text(sub, maxLines: 2, style: Theme.of(context).textTheme.labelSmall),
                    const SizedBox(height: 4),
                    Text(b.name.replaceFirst('Kalai ', ''), style: TextStyle(color: b.color, fontWeight: FontWeight.w700, fontSize: 12)),
                  ],
                ),
              ),
            ),
          ),
        );

    return Padding(
      padding: const EdgeInsets.only(top: 12),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          card(Business.travels, travel == null ? '…' : '${travel.bookings.pending}', 'bookings to confirm', onOpenBookings),
          card(Business.ecoPlates, eco == null ? '…' : '${eco.needsAction}', 'orders to handle', onOpenStore),
          card(Business.construction, construction == null ? '…' : '$construction', 'new quotation requests', onOpenEnquiries),
        ],
      ),
    );
  }
}
