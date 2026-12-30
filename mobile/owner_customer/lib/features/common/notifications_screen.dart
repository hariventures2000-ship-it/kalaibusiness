import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:kalai_core/kalai_core.dart';

/// The signed-in person's notifications, refreshed every 30 seconds while open.
final notificationsProvider = FutureProvider.autoDispose<List<AppNotification>>((ref) {
  refreshEvery(ref, const Duration(seconds: 30));
  return ref.watch(notificationRepositoryProvider).list();
});

/// Unread count for the bell badge. Refreshes every minute.
final unreadCountProvider = FutureProvider.autoDispose<int>((ref) async {
  refreshEvery(ref, const Duration(seconds: 60));
  final list = await ref.watch(notificationRepositoryProvider).list(limit: 50);
  return list.where((n) => n.isUnread).length;
});

class NotificationBell extends ConsumerWidget {
  const NotificationBell({super.key, this.color});
  final Color? color;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final count = ref.watch(unreadCountProvider).value ?? 0;
    return IconButton(
      tooltip: count > 0 ? 'Notifications, $count unread' : 'Notifications',
      onPressed: () => context.push('/notifications'),
      icon: Badge(isLabelVisible: count > 0, label: Text('$count'), child: Icon(Icons.notifications_none_rounded, color: color)),
    );
  }
}

class NotificationsScreen extends ConsumerWidget {
  const NotificationsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final list = ref.watch(notificationsProvider);
    final isOwner = ref.watch(accountProvider).value?.role == AppRole.superAdmin;
    return Scaffold(
      appBar: AppBar(
        title: const Text('Notifications'),
        actions: [
          TextButton(
            onPressed: () async {
              await runAction(context, () => ref.read(notificationRepositoryProvider).markAllRead());
              ref.invalidate(notificationsProvider);
              ref.invalidate(unreadCountProvider);
            },
            child: const Text('Mark all read'),
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: () => ref.refresh(notificationsProvider.future),
        child: AsyncView(
          value: list,
          onRetry: () => ref.invalidate(notificationsProvider),
          data: (items) => items.isEmpty
              ? ListView(children: const [SizedBox(height: 120), EmptyState(icon: Icons.notifications_off_outlined, title: 'No notifications yet')])
              : ListView.separated(
                  padding: const EdgeInsets.all(16),
                  itemCount: items.length,
                  separatorBuilder: (_, _) => const SizedBox(height: 8),
                  itemBuilder: (context, i) {
                    final n = items[i];
                    final bookingId = n.data['booking_id'] as String?;
                    final orderId = n.data['order_id'] as String?;
                    final enquiryId = n.data['enquiry_id'] as String?;
                    return Card(
                      child: ListTile(
                        leading: CircleAvatar(
                          backgroundColor: Theme.of(context).colorScheme.primary.withValues(alpha: n.isUnread ? 0.18 : 0.06),
                          child: Icon(Icons.notifications_rounded, color: Theme.of(context).colorScheme.primary),
                        ),
                        title: Text(n.title, style: TextStyle(fontWeight: n.isUnread ? FontWeight.w800 : FontWeight.w500)),
                        subtitle: Text(Fmt.ago(n.createdAt)),
                        trailing: n.isUnread ? const Icon(Icons.circle, size: 10, color: KalaiColors.violet) : null,
                        onTap: () async {
                          if (n.isUnread) {
                            await ref.read(notificationRepositoryProvider).markRead(n.id).catchError((_) {});
                            ref.invalidate(notificationsProvider);
                            ref.invalidate(unreadCountProvider);
                          }
                          if (!context.mounted) return;
                          if (bookingId != null) {
                            context.push(isOwner ? '/owner/booking/$bookingId' : '/customer/booking/$bookingId');
                          } else if (orderId != null) {
                            context.push(isOwner ? '/owner/store/order/$orderId' : '/customer/order/$orderId');
                          } else if (enquiryId != null) {
                            context.push(isOwner ? '/owner/enquiry/$enquiryId' : '/customer/enquiry/$enquiryId');
                          }
                        },
                      ),
                    );
                  },
                ),
        ),
      ),
    );
  }
}
