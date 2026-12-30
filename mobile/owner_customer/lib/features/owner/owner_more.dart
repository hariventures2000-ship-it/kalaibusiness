import 'package:flutter/material.dart';
import 'package:kalai_core/kalai_core.dart';

import '../common/launch.dart';
import '../customer/profile_screen.dart' show ThemeModeTile;
import 'owner_providers.dart';

class CustomersScreen extends ConsumerStatefulWidget {
  const CustomersScreen({super.key});

  @override
  ConsumerState<CustomersScreen> createState() => _CustomersScreenState();
}

class _CustomersScreenState extends ConsumerState<CustomersScreen> {
  String _search = '';

  @override
  Widget build(BuildContext context) {
    final customers = ref.watch(customersProvider(_search));
    return Scaffold(
      appBar: AppBar(title: const Text('Customers')),
      body: Column(children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
          child: TextField(
            textInputAction: TextInputAction.search,
            decoration: const InputDecoration(hintText: 'Search name, email or phone', prefixIcon: Icon(Icons.search)),
            onSubmitted: (v) => setState(() => _search = v.trim()),
          ),
        ),
        Expanded(
          child: AsyncView(
            value: customers,
            onRetry: () => ref.invalidate(customersProvider(_search)),
            data: (list) => list.isEmpty
                ? const EmptyState(icon: Icons.people_outline, title: 'No customers found')
                : ListView.separated(
                    padding: const EdgeInsets.all(16),
                    itemCount: list.length,
                    separatorBuilder: (_, _) => const SizedBox(height: 8),
                    itemBuilder: (context, i) {
                      final c = list[i];
                      return Card(
                        child: ListTile(
                          leading: CircleAvatar(child: Text(c.fullName.isEmpty ? '?' : c.fullName[0].toUpperCase())),
                          title: Text(c.fullName.isEmpty ? (c.email ?? 'Customer') : c.fullName, style: const TextStyle(fontWeight: FontWeight.w700)),
                          subtitle: Text('${c.phone ?? c.email ?? ''}\n${c.bookings} bookings · ${Fmt.money(c.paid)} paid'),
                          isThreeLine: true,
                          trailing: PopupMenuButton<String>(
                            tooltip: 'Actions',
                            onSelected: (action) async {
                              if (action == 'call') return callNumber(context, c.phone);
                              final enable = action == 'enable';
                              if (!enable &&
                                  !await confirmAction(context, title: 'Disable this account?', message: 'They will not be able to sign in or book.', action: 'Disable', danger: true)) {
                                return;
                              }
                              if (!context.mounted) return;
                              await runAction(context, () => ref.read(ownerRepositoryProvider).setCustomerActive(c.id, enable), success: enable ? 'Account enabled' : 'Account disabled');
                              ref.invalidate(customersProvider(_search));
                            },
                            itemBuilder: (_) => [
                              if (c.phone != null) const PopupMenuItem(value: 'call', child: Text('Call')),
                              c.isActive
                                  ? const PopupMenuItem(value: 'disable', child: Text('Disable account'))
                                  : const PopupMenuItem(value: 'enable', child: Text('Enable account')),
                            ],
                            child: Pill(label: c.isActive ? 'Active' : 'Disabled', color: c.isActive ? KalaiColors.success : KalaiColors.danger),
                          ),
                        ),
                      );
                    },
                  ),
          ),
        ),
      ]),
    );
  }
}

final _reportProvider = FutureProvider.autoDispose.family<Json, int>((ref, days) {
  final to = DateTime.now();
  return ref.watch(ownerRepositoryProvider).report(to.subtract(Duration(days: days)), to);
});

class ReportsScreen extends ConsumerStatefulWidget {
  const ReportsScreen({super.key});

  @override
  ConsumerState<ReportsScreen> createState() => _ReportsScreenState();
}

class _ReportsScreenState extends ConsumerState<ReportsScreen> {
  int _days = 30;

  @override
  Widget build(BuildContext context) {
    final report = ref.watch(_reportProvider(_days));
    return Scaffold(
      appBar: AppBar(title: const Text('Reports')),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          SegmentedButton<int>(
            segments: const [
              ButtonSegment(value: 7, label: Text('7 days')),
              ButtonSegment(value: 30, label: Text('30 days')),
              ButtonSegment(value: 90, label: Text('90 days')),
            ],
            selected: {_days},
            onSelectionChanged: (s) => setState(() => _days = s.first),
          ),
          const SizedBox(height: 8),
          AsyncView(
            value: report,
            loading: const SizedBox(height: 400, child: SkeletonList(count: 4)),
            onRetry: () => ref.invalidate(_reportProvider(_days)),
            data: (r) {
              final travel = asJson(r['travel']);
              final conversion = asJson(travel['conversion']);
              final byMethod = asJson(travel['payments_by_method']);
              final byStatus = asJson(travel['bookings_by_status']);
              final vehicles = asJsonList(travel['vehicle_utilization']);
              final drivers = asJsonList(travel['driver_utilization']);
              return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                const SectionTitle('Summary'),
                GridView.count(
                  crossAxisCount: 2,
                  shrinkWrap: true,
                  physics: const NeverScrollableScrollPhysics(),
                  mainAxisSpacing: 10,
                  crossAxisSpacing: 10,
                  childAspectRatio: 1.5,
                  children: [
                    StatTile(label: 'Payments received', value: Fmt.compactMoney(asDouble(travel['payments_received'])), icon: Icons.account_balance_wallet_outlined),
                    StatTile(label: 'Bookings created', value: '${asIntOr0(conversion['created'])}', icon: Icons.receipt_long),
                    StatTile(label: 'Confirmed', value: '${asIntOr0(conversion['confirmed'])}', icon: Icons.verified_outlined),
                    StatTile(label: 'Completed', value: '${asIntOr0(conversion['completed'])}', icon: Icons.task_alt, color: KalaiColors.success),
                    StatTile(label: 'New customers', value: '${asIntOr0(r['new_customers'])}', icon: Icons.person_add_alt),
                  ],
                ),
                if (byMethod.isNotEmpty) ...[
                  const SectionTitle('Payments by method'),
                  Card(child: Column(children: [
                    for (final e in byMethod.entries) ListTile(dense: true, title: Text(Fmt.titleCase(e.key)), trailing: Text(Fmt.money(asDouble(e.value)))),
                  ])),
                ],
                if (byStatus.isNotEmpty) ...[
                  const SectionTitle('Bookings by status'),
                  Card(child: Column(children: [
                    for (final e in byStatus.entries)
                      ListTile(dense: true, leading: StatusChip(BookingStatus.parse(e.key)), trailing: Text('${asIntOr0(e.value)}')),
                  ])),
                ],
                if (vehicles.isNotEmpty) ...[
                  const SectionTitle('Vehicle utilisation'),
                  Card(child: Column(children: [
                    for (final v in vehicles)
                      ListTile(
                        dense: true,
                        title: Text('${v['name']}${v['registration_number'] != null ? ' · ${v['registration_number']}' : ''}'),
                        subtitle: LinearProgressIndicator(value: ((asDouble(v['percent']) ?? 0) / 100).clamp(0, 1)),
                        trailing: Text('${asIntOr0(v['trips'])} trips · ${asDouble(v['percent']) ?? 0}%'),
                      ),
                  ])),
                ],
                if (drivers.isNotEmpty) ...[
                  const SectionTitle('Drivers'),
                  Card(child: Column(children: [
                    for (final d in drivers)
                      ListTile(
                        dense: true,
                        title: Text('${d['name']}'),
                        trailing: Text('${asIntOr0(d['trips'])} trips · ${asIntOr0(d['km'])} km · ${asIntOr0(d['declines'])} declined'),
                      ),
                  ])),
                ],
              ]);
            },
          ),
        ],
      ),
    );
  }
}

class SettingsScreen extends ConsumerWidget {
  const SettingsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return Scaffold(
      appBar: AppBar(title: const Text('Settings')),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          const ThemeModeTile(),
          const Card(
            child: ListTile(
              leading: Icon(Icons.web_outlined),
              title: Text('Prices, tracking rules and company details'),
              subtitle: Text('Change these on the admin website. The app uses the same settings.'),
            ),
          ),
          const SizedBox(height: 24),
          OutlinedButton.icon(
            style: OutlinedButton.styleFrom(foregroundColor: KalaiColors.danger),
            onPressed: () async {
              if (await confirmAction(context, title: 'Sign out?', action: 'Sign out', danger: true)) {
                await ref.read(authServiceProvider).signOut();
              }
            },
            icon: const Icon(Icons.logout_rounded),
            label: const Text('Sign out'),
          ),
        ],
      ),
    );
  }
}
