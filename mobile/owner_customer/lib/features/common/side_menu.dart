import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:kalai_core/kalai_core.dart';

/// Lets a page inside a side-menu shell open that shell's menu. Pages pushed on their own
/// (outside the shell) find no scope and keep their usual back arrow.
class MenuScope extends InheritedWidget {
  const MenuScope({super.key, required this.open, required super.child});
  final VoidCallback open;

  static VoidCallback? maybeOf(BuildContext context) => context.dependOnInheritedWidgetOfExactType<MenuScope>()?.open;

  @override
  bool updateShouldNotify(MenuScope oldWidget) => false;
}

/// The menu (☰) button for a section's top bar, or null outside a side-menu shell.
Widget? menuButton(BuildContext context, {Color? color}) {
  final open = MenuScope.maybeOf(context);
  if (open == null) return null;
  return IconButton(tooltip: 'Menu', onPressed: open, icon: Icon(Icons.menu_rounded, color: color));
}

/// One line of the side menu: either a section of the shell (switched in place) or a page (pushed).
class MenuEntry {
  const MenuEntry(this.icon, this.label, {this.section, this.route, this.color, this.badge});
  final IconData icon;
  final String label;
  final int? section;
  final String? route;
  final Color? color;
  final int? badge;
}

/// The side menu, laid out like the website's dashboard sidebar: groups of links, the signed-in
/// person at the top, sign out at the bottom.
class SideMenu extends ConsumerWidget {
  const SideMenu({super.key, required this.groups, required this.current, required this.onSection, this.caption, this.footer});
  final List<List<MenuEntry>> groups;
  final int current;
  final ValueChanged<int> onSection;
  final String? caption;
  final String? footer;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final theme = Theme.of(context);
    final profile = ref.watch(accountProvider).value?.profile;
    final name = profile?.displayName ?? '';
    // A floating glass pane, a little away from the screen edges, as on the websites.
    return Padding(
      padding: EdgeInsets.fromLTRB(10, MediaQuery.paddingOf(context).top + 8, 0, MediaQuery.paddingOf(context).bottom + 10),
      child: GlassPanel(
        child: NavigationDrawer(
          selectedIndex: null,
          backgroundColor: Colors.transparent,
          surfaceTintColor: Colors.transparent,
          shadowColor: Colors.transparent,
          elevation: 0,
          children: [
            Container(
              decoration: const BoxDecoration(gradient: KalaiColors.brandGradient),
              padding: const EdgeInsets.fromLTRB(20, 18, 20, 20),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(children: [
                    const KalaiMark(size: 30),
                    const SizedBox(width: 10),
                    Text('KALAI AGENCY', style: theme.textTheme.titleSmall?.copyWith(color: Colors.white, letterSpacing: 1.4, fontWeight: FontWeight.w800)),
                  ]),
                  const SizedBox(height: 18),
                  Row(children: [
                    CircleAvatar(
                      radius: 22,
                      backgroundColor: Colors.white24,
                      child: Text(name.isEmpty ? '?' : name.characters.first.toUpperCase(),
                          style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800, fontSize: 18)),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(name, maxLines: 1, overflow: TextOverflow.ellipsis, style: theme.textTheme.titleMedium?.copyWith(color: Colors.white, fontWeight: FontWeight.w700)),
                          if (caption != null) Text(caption!, style: theme.textTheme.bodySmall?.copyWith(color: Colors.white70)),
                        ],
                      ),
                    ),
                  ]),
                ],
              ),
            ),
            const SizedBox(height: 8),
            for (final (gi, group) in groups.indexed) ...[
              if (gi > 0) const Padding(padding: EdgeInsets.symmetric(horizontal: 24, vertical: 6), child: Divider(height: 1)),
              for (final entry in group) _tile(context, entry),
            ],
            const Padding(padding: EdgeInsets.symmetric(horizontal: 24, vertical: 6), child: Divider(height: 1)),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 12),
              child: ListTile(
                shape: const StadiumBorder(),
                leading: const Icon(Icons.logout_rounded, color: KalaiColors.danger),
                title: const Text('Sign out', style: TextStyle(color: KalaiColors.danger, fontWeight: FontWeight.w600)),
                onTap: () async {
                  // Read everything needed first: the menu closes (and this widget goes away)
                  // before signing out finishes.
                  final auth = ref.read(authServiceProvider);
                  final navigator = Navigator.of(context);
                  final messenger = ScaffoldMessenger.maybeOf(context);
                  if (!await confirmAction(context, title: 'Sign out?', action: 'Sign out', danger: true)) return;
                  navigator.pop();
                  try {
                    await auth.signOut();
                  } catch (error) {
                    messenger?.showSnackBar(SnackBar(content: Text(AppFailure.from(error).message)));
                  }
                },
              ),
            ),
            if (footer != null)
              Padding(
                padding: const EdgeInsets.fromLTRB(28, 8, 28, 24),
                child: Text(footer!, style: theme.textTheme.bodySmall?.copyWith(color: theme.colorScheme.onSurfaceVariant)),
              ),
          ],
        ),
      ),
    );
  }

  Widget _tile(BuildContext context, MenuEntry e) {
    final selected = e.section != null && e.section == current;
    final scheme = Theme.of(context).colorScheme;
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 1),
      // The current section: the websites' glowing violet-to-cyan pill with white words.
      child: DecoratedBox(
        decoration: ShapeDecoration(
          shape: const StadiumBorder(),
          gradient: selected ? Glass.activeGradient : null,
          shadows: selected ? Glass.activeGlow : null,
        ),
        child: ListTile(
          shape: const StadiumBorder(),
          selected: selected,
          selectedColor: Colors.white,
          leading: Icon(e.icon, color: selected ? Colors.white : (e.color ?? scheme.onSurface)),
          title: Text(e.label,
              style: TextStyle(fontWeight: selected ? FontWeight.w800 : FontWeight.w600, color: selected ? Colors.white : scheme.onSurface)),
          trailing: (e.badge ?? 0) > 0 ? Badge(label: Text('${e.badge}')) : (e.route != null ? const Icon(Icons.chevron_right, size: 18) : null),
          onTap: () {
            Navigator.pop(context);
            if (e.section != null) {
              onSection(e.section!);
            } else if (e.route != null) {
              context.push(e.route!);
            }
          },
        ),
      ),
    );
  }
}
