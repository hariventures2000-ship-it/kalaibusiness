import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../models/models.dart';
import '../repositories/repositories.dart';

/// Shows new rows of `public.notifications` (the same ones the website and the in-app list show)
/// as phone notifications in the status bar.
///
/// How it works, honestly: while the app is open, or in the background and still kept alive by
/// Android, it checks the signed-in account's notifications every 30 seconds and pops up the ones
/// that are new since the last check. When the app is reopened it pops up what arrived while it
/// was closed. It cannot wake a closed or force-stopped app: that needs Firebase Cloud Messaging,
/// which the project does not have yet (see mobile/README.md, "Phone notifications").
class PhoneAlerts with WidgetsBindingObserver {
  PhoneAlerts(this._client, {required this.appName, this.interval = const Duration(seconds: 30)});

  final SupabaseClient _client;
  final String appName;
  final Duration interval;

  static const _channelId = 'kalai_updates';
  final _plugin = FlutterLocalNotificationsPlugin();
  Timer? _timer;
  StreamSubscription<AuthState>? _auth;
  bool _started = false;
  bool _checking = false;

  String _key(String uid) => 'phone_alerts_last_seen_$uid';

  Future<void> start() async {
    if (_started || kIsWeb || defaultTargetPlatform != TargetPlatform.android) return;
    _started = true;
    try {
      await _plugin.initialize(
        settings: const InitializationSettings(android: AndroidInitializationSettings('@mipmap/ic_launcher')),
      );
      final android = _plugin.resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>();
      await android?.createNotificationChannel(const AndroidNotificationChannel(
        _channelId,
        'Bookings, orders and enquiries',
        description: 'Updates on your bookings, trips, Eco Plates orders and quotations.',
        importance: Importance.high,
      ));
    } catch (e) {
      debugPrint('Phone notifications are not available: $e');
      return;
    }
    WidgetsBinding.instance.addObserver(this);
    _auth = _client.auth.onAuthStateChange.listen((state) {
      if (state.session != null) {
        _askPermission();
        check();
      }
    });
    _timer = Timer.periodic(interval, (_) => check());
    if (_client.auth.currentUser != null) {
      unawaited(_askPermission());
      unawaited(check());
    }
  }

  bool _asked = false;
  Future<void> _askPermission() async {
    if (_asked) return;
    _asked = true;
    try {
      await _plugin.resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>()?.requestNotificationsPermission();
    } catch (_) {}
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) check();
  }

  /// Pops up notifications newer than the last one already shown. The first check after signing
  /// in on this phone only remembers where the list stands, so old history is not replayed.
  Future<void> check() async {
    final uid = _client.auth.currentUser?.id;
    if (uid == null || _checking) return;
    _checking = true;
    try {
      final prefs = await SharedPreferences.getInstance();
      final lastSeen = DateTime.tryParse(prefs.getString(_key(uid)) ?? '');
      final list = await NotificationRepository(_client).list(limit: 20);
      if (list.isEmpty) {
        if (lastSeen == null) await prefs.setString(_key(uid), DateTime.now().toUtc().toIso8601String());
        return;
      }
      final newest = list.map((n) => n.createdAt).reduce((a, b) => a.isAfter(b) ? a : b);
      if (lastSeen != null) {
        final fresh = list.where((n) => n.isUnread && n.createdAt.isAfter(lastSeen)).toList()
          ..sort((a, b) => a.createdAt.compareTo(b.createdAt));
        for (final n in fresh.length > 4 ? fresh.sublist(fresh.length - 4) : fresh) {
          await _show(n);
        }
      }
      await prefs.setString(_key(uid), newest.toUtc().toIso8601String());
    } catch (e) {
      debugPrint('Notification check skipped: $e');
    } finally {
      _checking = false;
    }
  }

  Future<void> _show(AppNotification n) => _plugin.show(
        id: n.id.hashCode & 0x7fffffff,
        title: n.title,
        body: 'Open $appName for the details.',
        notificationDetails: const NotificationDetails(
          android: AndroidNotificationDetails(
            _channelId,
            'Bookings, orders and enquiries',
            importance: Importance.high,
            priority: Priority.high,
          ),
        ),
      );

  static PhoneAlerts? _instance;

  /// Starts phone notifications for the whole app, once. Call after the backend is set up.
  static void startForApp(String appName) {
    _instance ??= PhoneAlerts(Supabase.instance.client, appName: appName);
    unawaited(_instance!.start());
  }

  void dispose() {
    _timer?.cancel();
    _auth?.cancel();
    if (_started) WidgetsBinding.instance.removeObserver(this);
  }
}
