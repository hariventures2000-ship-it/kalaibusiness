import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:kalai_core/kalai_core.dart';

import '../common/notifications_screen.dart';
import '../common/support_card.dart';

/// Profile, theme and sign-out. Used by customers; the owner reaches the same settings from "More".
class ProfileScreen extends ConsumerWidget {
  const ProfileScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final account = ref.watch(accountProvider).value;
    final profile = account?.profile;
    final theme = Theme.of(context);
    return Scaffold(
      appBar: AppBar(title: const Text('Profile'), actions: const [NotificationBell()]),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          if (profile != null)
            Card(
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Row(children: [
                  CircleAvatar(
                    radius: 30,
                    backgroundImage: profile.photo != null ? NetworkImage(profile.photo!) : null,
                    child: profile.photo == null ? Text(profile.initials, style: const TextStyle(fontWeight: FontWeight.w800)) : null,
                  ),
                  const SizedBox(width: 16),
                  Expanded(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text(profile.displayName, style: theme.textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w800)),
                      if (profile.email != null) Text(profile.email!, style: theme.textTheme.bodySmall),
                      if (profile.phone != null) Text(profile.phone!, style: theme.textTheme.bodySmall),
                    ]),
                  ),
                  IconButton(tooltip: 'Edit profile', onPressed: () => _edit(context, ref, profile), icon: const Icon(Icons.edit_outlined)),
                ]),
              ),
            ),
          const SectionTitle('Kalai Eco Plates'),
          Card(
            child: Column(children: [
              ListTile(
                leading: const Icon(Icons.inventory_2_outlined),
                title: const Text('My orders'),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => context.push('/customer/orders'),
              ),
              ListTile(
                leading: const Icon(Icons.shopping_cart_outlined),
                title: const Text('Cart'),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => context.push('/customer/cart'),
              ),
              ListTile(
                leading: const Icon(Icons.location_on_outlined),
                title: const Text('Delivery addresses'),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => context.push('/customer/addresses'),
              ),
            ]),
          ),
          const SectionTitle('Kalai Construction and enquiries'),
          Card(
            child: Column(children: [
              ListTile(
                leading: const Icon(Icons.request_quote_outlined),
                title: const Text('Request a construction quotation'),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => context.push('/customer/quotation'),
              ),
              ListTile(
                leading: const Icon(Icons.forum_outlined),
                title: const Text('My enquiries and quotations'),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => context.push('/customer/enquiries'),
              ),
              ListTile(
                leading: const Icon(Icons.edit_note_rounded),
                title: const Text('Send an enquiry'),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => context.push('/customer/enquiry/new'),
              ),
            ]),
          ),
          const SectionTitle('Preferences'),
          const ThemeModeTile(),
          Card(
            child: ListTile(
              leading: const Icon(Icons.notifications_none_rounded),
              title: const Text('Notifications'),
              trailing: const Icon(Icons.chevron_right),
              onTap: () => context.push('/notifications'),
            ),
          ),
          const SectionTitle('Customer support'),
          const SupportCard(),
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

  Future<void> _edit(BuildContext context, WidgetRef ref, Profile profile) async {
    final name = TextEditingController(text: profile.fullName);
    final phone = TextEditingController(text: profile.phone ?? '');
    final address = TextEditingController(text: profile.address ?? '');
    final saved = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (context) => Padding(
        padding: EdgeInsets.fromLTRB(20, 0, 20, MediaQuery.viewInsetsOf(context).bottom + 20),
        child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Text('Edit profile', style: Theme.of(context).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800)),
          const SizedBox(height: 16),
          TextField(controller: name, decoration: const InputDecoration(labelText: 'Full name')),
          const SizedBox(height: 12),
          TextField(controller: phone, keyboardType: TextInputType.phone, decoration: const InputDecoration(labelText: 'Phone')),
          const SizedBox(height: 12),
          TextField(controller: address, maxLines: 2, decoration: const InputDecoration(labelText: 'Address')),
          const SizedBox(height: 16),
          FilledButton(
            onPressed: () async {
              final ok = await runAction(
                context,
                () => ref.read(customerRepositoryProvider).updateProfile(fullName: name.text, phone: phone.text, address: address.text),
              );
              if (ok && context.mounted) Navigator.pop(context, true);
            },
            child: const Text('Save'),
          ),
        ]),
      ),
    );
    if (saved == true) ref.invalidate(accountProvider);
  }
}

class ThemeModeTile extends ConsumerWidget {
  const ThemeModeTile({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final mode = ref.watch(themeModeProvider);
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Row(children: [
          const Icon(Icons.palette_outlined),
          const SizedBox(width: 12),
          const Expanded(child: Text('Theme')),
          SegmentedButton<ThemeMode>(
            showSelectedIcon: false,
            segments: const [
              ButtonSegment(value: ThemeMode.light, icon: Icon(Icons.light_mode_outlined), tooltip: 'Light'),
              ButtonSegment(value: ThemeMode.system, icon: Icon(Icons.brightness_auto_outlined), tooltip: 'Follow phone'),
              ButtonSegment(value: ThemeMode.dark, icon: Icon(Icons.dark_mode_outlined), tooltip: 'Dark'),
            ],
            selected: {mode},
            onSelectionChanged: (s) => ref.read(themeModeProvider.notifier).set(s.first),
          ),
        ]),
      ),
    );
  }
}

/// Settings, as on the website's dashboard: theme, notifications, sign out.
class CustomerSettingsScreen extends ConsumerWidget {
  const CustomerSettingsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final email = ref.watch(accountProvider).value?.profile.email;
    return Scaffold(
      appBar: AppBar(title: const Text('Settings')),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          const SectionTitle('Appearance'),
          const ThemeModeTile(),
          const SectionTitle('Account'),
          Card(
            child: Column(children: [
              ListTile(leading: const Icon(Icons.mail_outline), title: const Text('Email'), subtitle: Text(email ?? '—')),
              ListTile(
                leading: const Icon(Icons.person_outline_rounded),
                title: const Text('Edit profile'),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => context.push('/customer/profile'),
              ),
              ListTile(
                leading: const Icon(Icons.notifications_none_rounded),
                title: const Text('Notifications'),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => context.push('/notifications'),
              ),
            ]),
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

/// Help, as on the website's dashboard: contact the team, or send an enquiry to any business.
class HelpScreen extends StatelessWidget {
  const HelpScreen({super.key});

  @override
  Widget build(BuildContext context) {
    Widget link(IconData icon, String title, String route) => ListTile(
          leading: Icon(icon),
          title: Text(title),
          trailing: const Icon(Icons.chevron_right),
          onTap: () => context.push(route),
        );
    return Scaffold(
      appBar: AppBar(title: const Text('Help')),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          const SectionTitle('Contact us'),
          const SupportCard(),
          const SectionTitle('Write to us'),
          Card(
            child: Column(children: [
              link(Icons.edit_note_rounded, 'Send an enquiry', '/customer/enquiry/new'),
              link(Icons.forum_outlined, 'My enquiries and quotations', '/customer/enquiries'),
              link(Icons.request_quote_outlined, 'Construction quotation', '/customer/quotation'),
            ]),
          ),
          const SectionTitle('Your activity'),
          Card(
            child: Column(children: [
              link(Icons.inventory_2_outlined, 'Eco Plates orders', '/customer/orders'),
              link(Icons.location_on_outlined, 'Delivery addresses', '/customer/addresses'),
              link(Icons.notifications_none_rounded, 'Notifications', '/notifications'),
            ]),
          ),
        ],
      ),
    );
  }
}
