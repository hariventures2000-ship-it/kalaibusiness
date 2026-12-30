import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:kalai_core/kalai_core.dart';

import '../common/notifications_screen.dart';
import '../common/side_menu.dart';

/// The page top used across the customer area, like the website's dashboard: menu button,
/// small eyebrow line, page title and the notification bell.
class PageTop extends StatelessWidget {
  const PageTop({super.key, required this.title, this.eyebrow, this.icon, this.color, this.subtitle, this.action});
  final String title;
  final String? eyebrow;
  final IconData? icon;
  final Color? color;
  final String? subtitle;
  final Widget? action;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final tint = color ?? theme.colorScheme.primary;
    return Padding(
      padding: EdgeInsets.fromLTRB(8, MediaQuery.paddingOf(context).top + 6, 8, 4),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              ?menuButton(context),
              if (icon != null) ...[
                const SizedBox(width: 4),
                Container(
                  padding: const EdgeInsets.all(8),
                  decoration: BoxDecoration(color: tint.withValues(alpha: 0.14), borderRadius: BorderRadius.circular(12)),
                  child: Icon(icon, color: tint, size: 20),
                ),
                const SizedBox(width: 10),
              ] else
                const SizedBox(width: 8),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    if (eyebrow != null)
                      Text(eyebrow!, maxLines: 1, overflow: TextOverflow.ellipsis, style: theme.textTheme.labelMedium?.copyWith(color: theme.colorScheme.onSurfaceVariant)),
                    Text(title, maxLines: 1, overflow: TextOverflow.ellipsis, style: theme.textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800)),
                  ],
                ),
              ),
              const NotificationBell(),
            ],
          ),
          if (subtitle != null || action != null)
            Padding(
              padding: const EdgeInsets.fromLTRB(8, 10, 8, 0),
              child: Row(
                children: [
                  if (subtitle != null)
                    Expanded(child: Text(subtitle!, style: theme.textTheme.bodyMedium?.copyWith(color: theme.colorScheme.onSurfaceVariant)))
                  else
                    const Spacer(),
                  ?action,
                ],
              ),
            ),
        ],
      ),
    );
  }
}

/// One tab of a business workspace (the row of links under the workspace title on the website).
class WorkspaceTab {
  const WorkspaceTab(this.icon, this.label, this.onTap);
  final IconData icon;
  final String label;
  final VoidCallback? onTap;
}

/// The horizontally scrolling tab row of a business workspace. The first tab is the page itself.
class WorkspaceTabs extends StatelessWidget {
  const WorkspaceTabs({super.key, required this.tabs, required this.color});
  final List<WorkspaceTab> tabs;
  final Color color;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      height: 46,
      child: ListView.separated(
        scrollDirection: Axis.horizontal,
        padding: const EdgeInsets.symmetric(horizontal: 16),
        itemCount: tabs.length,
        separatorBuilder: (_, _) => const SizedBox(width: 8),
        itemBuilder: (_, i) {
          final t = tabs[i];
          final on = i == 0;
          return ActionChip(
            avatar: Icon(t.icon, size: 18, color: on ? Colors.white : color),
            label: Text(t.label),
            labelStyle: TextStyle(fontWeight: on ? FontWeight.w800 : FontWeight.w500, color: on ? Colors.white : null),
            backgroundColor: on ? color : null,
            side: on ? BorderSide.none : null,
            onPressed: t.onTap ?? () {},
          );
        },
      ),
    );
  }
}

/// A number card, like the website's stat tiles. Two per row on phones.
class StatCard extends StatelessWidget {
  const StatCard({super.key, required this.icon, required this.label, required this.value, this.color, this.onTap});
  final IconData icon;
  final String label;
  final String value;
  final Color? color;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final tint = color ?? theme.colorScheme.primary;
    return Card(
      margin: EdgeInsets.zero,
      child: InkWell(
        borderRadius: BorderRadius.circular(20),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Row(
            children: [
              Container(
                padding: const EdgeInsets.all(9),
                decoration: BoxDecoration(color: tint.withValues(alpha: 0.14), borderRadius: BorderRadius.circular(12)),
                child: Icon(icon, color: tint, size: 20),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(label, maxLines: 1, overflow: TextOverflow.ellipsis, style: theme.textTheme.labelMedium?.copyWith(color: theme.colorScheme.onSurfaceVariant)),
                    FittedBox(
                      fit: BoxFit.scaleDown,
                      alignment: Alignment.centerLeft,
                      child: CountUpText(value, style: theme.textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w900)),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// A grid of [StatCard]s, two to a row.
class StatGrid extends StatelessWidget {
  const StatGrid({super.key, required this.children});
  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    final rows = <Widget>[];
    for (var i = 0; i < children.length; i += 2) {
      rows.add(Padding(
        padding: const EdgeInsets.only(bottom: 10),
        child: IntrinsicHeight(
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Expanded(child: children[i]),
              const SizedBox(width: 10),
              Expanded(child: i + 1 < children.length ? children[i + 1] : const SizedBox()),
            ],
          ),
        ),
      ));
    }
    return Column(children: rows);
  }
}

/// A card with a title and an optional "View all" link, for the dashboard's lists.
class PanelCard extends StatelessWidget {
  const PanelCard({super.key, required this.title, required this.child, this.onViewAll, this.viewAllLabel = 'View all'});
  final String title;
  final Widget child;
  final VoidCallback? onViewAll;
  final String viewAllLabel;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Card(
      margin: const EdgeInsets.only(bottom: 14),
      child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 14, 8, 10),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              children: [
                Expanded(child: Text(title, style: theme.textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w800))),
                if (onViewAll != null)
                  TextButton(
                    onPressed: onViewAll,
                    child: Row(mainAxisSize: MainAxisSize.min, children: [Text(viewAllLabel), const SizedBox(width: 4), const Icon(Icons.arrow_forward_rounded, size: 16)]),
                  ),
              ],
            ),
            Padding(padding: const EdgeInsets.only(right: 8), child: child),
          ],
        ),
      ),
    );
  }
}

/// One booking as a row of the website's bookings table: reference, trip type, route, pickup,
/// status, payment and amount. Tapping opens the booking.
class BookingRow extends StatelessWidget {
  const BookingRow({super.key, required this.booking, this.divider = true});
  final Booking booking;
  final bool divider;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final b = booking;
    final route = [b.pickup, ...b.stops, b.drop].where((p) => p.trim().isNotEmpty).join(' → ');
    return InkWell(
      onTap: () => context.push('/customer/booking/${b.id}'),
      child: Container(
        padding: const EdgeInsets.symmetric(vertical: 12),
        decoration: divider ? BoxDecoration(border: Border(top: BorderSide(color: theme.dividerColor.withValues(alpha: 0.4)))) : null,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Expanded(
                  child: Text(b.reference, style: TextStyle(color: KalaiColors.cyan, fontWeight: FontWeight.w800, fontSize: theme.textTheme.bodyMedium?.fontSize)),
                ),
                Text(b.price == null ? 'To be confirmed' : Fmt.money(b.price), style: const TextStyle(fontWeight: FontWeight.w800)),
              ],
            ),
            const SizedBox(height: 2),
            Text('${b.tripType.label} · ${b.vehicleName}', style: theme.textTheme.bodySmall?.copyWith(color: theme.colorScheme.onSurfaceVariant)),
            const SizedBox(height: 6),
            Text(route, maxLines: 3, overflow: TextOverflow.ellipsis, style: theme.textTheme.bodyMedium),
            const SizedBox(height: 8),
            Wrap(
              spacing: 8,
              runSpacing: 6,
              crossAxisAlignment: WrapCrossAlignment.center,
              children: [
                StatusChip(b.status),
                Text(b.paymentStatus == PaymentStatus.pending && !b.status.isClosed ? 'Payment pending' : b.paymentStatus.label,
                    style: theme.textTheme.bodySmall),
                Text('· ${Fmt.dateTime(b.startsAt)}', style: theme.textTheme.bodySmall?.copyWith(color: theme.colorScheme.onSurfaceVariant)),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

/// One enquiry or quotation request, like the website's "Enquiries and quotations" list.
class EnquiryRow extends StatelessWidget {
  const EnquiryRow({super.key, required this.enquiry, this.divider = true, this.showDetails = false});
  final Enquiry enquiry;
  final bool divider;
  final bool showDetails;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final e = enquiry;
    return InkWell(
      onTap: () => context.push('/customer/enquiry/${e.id}'),
      child: Container(
        padding: const EdgeInsets.symmetric(vertical: 12),
        decoration: divider ? BoxDecoration(border: Border(top: BorderSide(color: theme.dividerColor.withValues(alpha: 0.4)))) : null,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(child: Text(e.subject, style: const TextStyle(fontWeight: FontWeight.w800))),
                const SizedBox(width: 8),
                Pill(label: e.statusLabel, color: e.status == 'closed' ? KalaiColors.success : KalaiColors.warning),
              ],
            ),
            const SizedBox(height: 2),
            Text('${e.isQuotation ? 'Quotation' : 'Enquiry'} · ${Fmt.date(e.createdAt)}',
                style: theme.textTheme.bodySmall?.copyWith(color: theme.colorScheme.onSurfaceVariant)),
            if (showDetails) ...[
              const SizedBox(height: 8),
              Text(e.message, maxLines: 12, overflow: TextOverflow.ellipsis, style: theme.textTheme.bodyMedium?.copyWith(height: 1.45)),
            ],
          ],
        ),
      ),
    );
  }
}
