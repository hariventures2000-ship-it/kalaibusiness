import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:kalai_core/kalai_core.dart';

import '../common/notifications_screen.dart';
import '../common/side_menu.dart';
import '../construction/construction_screen.dart';
import '../eco/eco_workspace.dart';
import 'customer_hub.dart';
import 'my_bookings_screen.dart';
import 'travel_workspace.dart';

/// The customer area, laid out like the website's dashboard: a side menu with Overview and
/// Bookings, the three businesses (Travels, Eco Plates, Construction), then Notifications,
/// Profile, Settings and Help. The bottom bar switches between the five main sections.
class CustomerShell extends ConsumerStatefulWidget {
  const CustomerShell({super.key});

  @override
  ConsumerState<CustomerShell> createState() => _CustomerShellState();
}

class _CustomerShellState extends ConsumerState<CustomerShell> {
  final _scaffold = GlobalKey<ScaffoldState>();
  int _section = 0;
  // Sections are built the first time they are opened, so nothing plays or loads unseen.
  final _opened = <int>{0};

  void _go(int section) => setState(() {
        _section = section;
        _opened.add(section);
      });

  @override
  Widget build(BuildContext context) {
    final unread = ref.watch(unreadCountProvider).value ?? 0;
    return Scaffold(
      key: _scaffold,
      drawer: SideMenu(
        current: _section,
        onSection: _go,
        caption: 'Customer account',
        groups: [
          const [
            MenuEntry(Icons.dashboard_outlined, 'Overview', section: 0),
            MenuEntry(Icons.bookmark_border_rounded, 'My bookings', section: 1),
          ],
          [
            MenuEntry(Business.travels.icon, 'Kalai Travels', section: 2, color: Business.travels.color),
            MenuEntry(Business.ecoPlates.icon, 'Kalai Eco Plates', section: 3, color: Business.ecoPlates.color),
            MenuEntry(Business.construction.icon, 'Kalai Construction', section: 4, color: Business.construction.color),
          ],
          [
            MenuEntry(Icons.notifications_none_rounded, 'Notifications', route: '/notifications', badge: unread),
            const MenuEntry(Icons.person_outline_rounded, 'Profile', route: '/customer/profile'),
            const MenuEntry(Icons.settings_outlined, 'Settings', route: '/customer/settings'),
            const MenuEntry(Icons.support_agent_rounded, 'Help', route: '/customer/help'),
          ],
        ],
      ),
      body: MenuScope(
        open: () => _scaffold.currentState?.openDrawer(),
        child: IndexedStack(
          index: _section,
          children: [
            for (final (i, section) in [
              CustomerHub(onOpen: _go),
              const MyBookingsScreen(),
              TravelWorkspace(onOpenBookings: () => _go(1)),
              const EcoWorkspace(),
              const ConstructionScreen(),
            ].indexed)
              _opened.contains(i) ? section : const SizedBox.shrink(),
          ],
        ),
      ),
      bottomNavigationBar: CompactNavBar(
        selected: _section,
        onSelected: _go,
        items: const [
          CompactNavItem(Icons.dashboard_outlined, Icons.dashboard_rounded, 'Overview'),
          CompactNavItem(Icons.bookmark_border_rounded, Icons.bookmark_rounded, 'Bookings'),
          CompactNavItem(Icons.directions_car_outlined, Icons.directions_car_filled_rounded, 'Travels'),
          CompactNavItem(Icons.eco_outlined, Icons.eco_rounded, 'Eco Plates'),
          CompactNavItem(Icons.apartment_outlined, Icons.apartment_rounded, 'Construction'),
        ],
      ),
    );
  }
}

class VehicleCard extends StatelessWidget {
  const VehicleCard({super.key, required this.vehicle});
  final CatalogVehicle vehicle;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Card(
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: () => context.push('/customer/book?vehicle=${vehicle.id}'),
        child: Row(
          children: [
            SizedBox(
              width: 120,
              height: 120,
              child: vehicle.image == null
                  ? Container(
                      color: theme.colorScheme.primary.withValues(alpha: 0.08),
                      child: Icon(Icons.directions_car_filled_rounded, size: 48, color: theme.colorScheme.primary),
                    )
                  : Image.network(
                      vehicle.image!,
                      fit: BoxFit.cover,
                      semanticLabel: vehicle.name,
                      errorBuilder: (_, _, _) => Icon(Icons.directions_car_filled_rounded, size: 48, color: theme.colorScheme.primary),
                    ),
            ),
            Expanded(
              child: Padding(
                padding: const EdgeInsets.all(14),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(vehicle.name, style: theme.textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w800)),
                    Text(vehicle.category, style: theme.textTheme.bodySmall?.copyWith(color: theme.hintColor)),
                    const SizedBox(height: 8),
                    Wrap(
                      spacing: 10,
                      runSpacing: 4,
                      children: [
                        _Spec(icon: Icons.event_seat_outlined, text: '${vehicle.seats} seats'),
                        if (vehicle.bags != null) _Spec(icon: Icons.luggage_outlined, text: '${vehicle.bags} bags'),
                        if (vehicle.hasAc) const _Spec(icon: Icons.ac_unit_rounded, text: 'AC'),
                      ],
                    ),
                    const SizedBox(height: 8),
                    if (vehicle.rate != null)
                      Text.rich(TextSpan(children: [
                        TextSpan(text: Fmt.money(vehicle.rate), style: theme.textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w800, color: theme.colorScheme.primary)),
                        TextSpan(text: ' ${vehicle.rateLabel}', style: theme.textTheme.bodySmall),
                      ])),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _Spec extends StatelessWidget {
  const _Spec({required this.icon, required this.text});
  final IconData icon;
  final String text;

  @override
  Widget build(BuildContext context) {
    return Row(mainAxisSize: MainAxisSize.min, children: [
      Icon(icon, size: 15, color: Theme.of(context).hintColor),
      const SizedBox(width: 3),
      Text(text, style: Theme.of(context).textTheme.bodySmall),
    ]);
  }
}

class BookingCard extends StatelessWidget {
  const BookingCard({super.key, required this.booking, this.highlight = false, this.basePath = '/customer/booking'});
  final Booking booking;
  final bool highlight;
  final String basePath;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Card(
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: () => context.push('$basePath/${booking.id}'),
        child: Container(
          decoration: highlight
              ? BoxDecoration(border: Border(left: BorderSide(color: StatusChip.colorOf(booking.status), width: 4)))
              : null,
          padding: const EdgeInsets.all(14),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Expanded(child: Text(booking.reference, style: theme.textTheme.labelLarge?.copyWith(color: theme.hintColor))),
                  StatusChip(booking.status),
                ],
              ),
              const SizedBox(height: 8),
              _RouteLine(from: booking.pickup, to: booking.drop),
              const SizedBox(height: 10),
              Row(
                children: [
                  Icon(Icons.schedule_rounded, size: 16, color: theme.hintColor),
                  const SizedBox(width: 4),
                  Expanded(child: Text('${Fmt.date(booking.startsAt)} · ${Fmt.time(booking.startsAt)}', style: theme.textTheme.bodySmall)),
                  Text(Fmt.money(booking.price), style: theme.textTheme.titleSmall?.copyWith(fontWeight: FontWeight.w800)),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _RouteLine extends StatelessWidget {
  const _RouteLine({required this.from, required this.to});
  final String from;
  final String to;

  @override
  Widget build(BuildContext context) {
    final style = Theme.of(context).textTheme.bodyMedium?.copyWith(fontWeight: FontWeight.w600);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(children: [const Icon(Icons.trip_origin, size: 16, color: KalaiColors.success), const SizedBox(width: 8), Expanded(child: Text(from, maxLines: 1, overflow: TextOverflow.ellipsis, style: style))]),
        const Padding(padding: EdgeInsets.only(left: 7), child: SizedBox(height: 10, child: VerticalDivider(width: 2, thickness: 2))),
        Row(children: [const Icon(Icons.flag_rounded, size: 16, color: KalaiColors.danger), const SizedBox(width: 8), Expanded(child: Text(to, maxLines: 1, overflow: TextOverflow.ellipsis, style: style))]),
      ],
    );
  }
}
