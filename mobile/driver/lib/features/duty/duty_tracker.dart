import 'dart:async';
import 'dart:io';

import 'package:device_info_plus/device_info_plus.dart';
import 'package:flutter/foundation.dart';
import 'package:kalai_core/kalai_core.dart';
import 'package:package_info_plus/package_info_plus.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:uuid/uuid.dart';

import 'location_queue.dart';
import 'location_source.dart';

/// Why location sharing cannot run right now.
enum TrackingBlock { none, serviceOff, permissionDenied, permissionForever, notAllowedToWork, trackingDisabled }

@immutable
class DutyStatus {
  const DutyStatus({
    this.server,
    this.tracking = false,
    this.busy = false,
    this.block = TrackingBlock.none,
    this.backgroundAllowed = false,
    this.queued = 0,
    this.lastFixAt,
    this.lastSentAt,
    this.lastAccuracy,
    this.problem,
  });

  /// The server's view (`driver_tracking_state`). Null until loaded.
  final DutyState? server;

  /// True while this phone is collecting and sending positions.
  final bool tracking;
  final bool busy;
  final TrackingBlock block;

  /// "Allow all the time" (Android) / "Always" (iOS) was granted.
  final bool backgroundAllowed;
  final int queued;
  final DateTime? lastFixAt;
  final DateTime? lastSentAt;
  final double? lastAccuracy;
  final AppFailure? problem;

  bool get onDuty => server?.onDuty ?? false;

  DutyStatus copyWith({
    DutyState? server,
    bool? tracking,
    bool? busy,
    TrackingBlock? block,
    bool? backgroundAllowed,
    int? queued,
    DateTime? lastFixAt,
    DateTime? lastSentAt,
    double? lastAccuracy,
    AppFailure? problem,
    bool clearProblem = false,
  }) =>
      DutyStatus(
        server: server ?? this.server,
        tracking: tracking ?? this.tracking,
        busy: busy ?? this.busy,
        block: block ?? this.block,
        backgroundAllowed: backgroundAllowed ?? this.backgroundAllowed,
        queued: queued ?? this.queued,
        lastFixAt: lastFixAt ?? this.lastFixAt,
        lastSentAt: lastSentAt ?? this.lastSentAt,
        lastAccuracy: lastAccuracy ?? this.lastAccuracy,
        problem: clearProblem ? null : (problem ?? this.problem),
      );
}

final dutyTrackerProvider = NotifierProvider<DutyTracker, DutyStatus>(DutyTracker.new);

/// On-duty location sharing for the signed-in driver.
///
/// - Going on duty registers this phone and records consent on the server (`driver_start_duty`).
/// - Positions come from a [LocationSource]: today the phone's GPS ([PhoneGpsSource]), with a
///   foreground-service notification on Android while on duty.
/// - Every reading is queued on the phone first and sent in batches (`driver_report_locations`),
///   so readings taken without signal are sent when it returns. The server rejects duplicates.
/// - Ending duty (or the owner suspending the driver) stops tracking.
///
/// Nothing can keep tracking after the app is force-stopped, the phone is switched off, or the OS
/// stops the app; the owner's map then shows the position as stale.
class DutyTracker extends Notifier<DutyStatus> {
  static const _deviceKey = 'kalai.driver.device_id';
  static const _queueKey = 'kalai.driver.location_queue';

  final _queue = LocationQueue();
  StreamSubscription<LocationPoint>? _positions;
  Timer? _flushTimer;
  bool _flushing = false;
  int _interval = 45;
  String? _deviceId;
  SharedPreferences? _prefs;

  @override
  DutyStatus build() {
    ref.onDispose(_stopStream);
    Future.microtask(_restore);
    return const DutyStatus();
  }

  DriverRepository get _repo => ref.read(driverRepositoryProvider);

  Future<SharedPreferences> get _store async => _prefs ??= await SharedPreferences.getInstance();

  /// A random id for this installation, as the server expects (16–64 letters, digits or dashes).
  Future<String> _device() async {
    if (_deviceId != null) return _deviceId!;
    final prefs = await _store;
    var id = prefs.getString(_deviceKey);
    if (id == null || !RegExp(r'^[A-Za-z0-9-]{16,64}$').hasMatch(id)) {
      id = const Uuid().v4();
      await prefs.setString(_deviceKey, id);
    }
    return _deviceId = id;
  }

  /// After a restart: load queued readings, ask the server, and resume if this phone is on duty.
  Future<void> _restore() async {
    final prefs = await _store;
    _queue.decode(prefs.getString(_queueKey));
    _queue.prune();
    state = state.copyWith(queued: _queue.length);
    await refresh();
    final server = state.server;
    if (server != null && server.onDuty && server.sessionDevice == await _device()) {
      await _startStream();
    }
  }

  /// Reloads the server's view of duty and the current trip.
  Future<void> refresh() async {
    try {
      final server = await _repo.dutyState();
      _interval = server.intervalSeconds;
      state = state.copyWith(
        server: server,
        block: !server.enabled
            ? TrackingBlock.trackingDisabled
            : (!server.canWork ? TrackingBlock.notAllowedToWork : (state.block == TrackingBlock.trackingDisabled || state.block == TrackingBlock.notAllowedToWork ? TrackingBlock.none : state.block)),
      );
      // Duty was ended elsewhere (owner, suspension, another phone): stop here too.
      if (state.tracking && (!server.onDuty || server.sessionDevice != await _device())) {
        await _stopStream();
      }
    } catch (e) {
      state = state.copyWith(problem: AppFailure.from(e));
    }
  }

  LocationSource get _source => ref.read(locationSourceProvider);

  /// Checks that location is on and allowed. Asks for permission when needed.
  Future<bool> _ensurePermission() async {
    final access = await _source.ensureAccess();
    switch (access) {
      case LocationAccess.serviceOff:
        state = state.copyWith(block: TrackingBlock.serviceOff);
        return false;
      case LocationAccess.deniedForever:
        state = state.copyWith(block: TrackingBlock.permissionForever);
        return false;
      case LocationAccess.denied:
        state = state.copyWith(block: TrackingBlock.permissionDenied);
        return false;
      case LocationAccess.granted:
      case LocationAccess.grantedAlways:
        state = state.copyWith(block: TrackingBlock.none, backgroundAllowed: access == LocationAccess.grantedAlways);
        return true;
    }
  }

  Future<void> openLocationSettings() => _source.openLocationSettings();
  Future<void> openAppSettings() => _source.openAppSettings();

  /// Start duty. Call only after the driver has agreed to location sharing on screen.
  Future<void> startDuty() async {
    if (state.busy) return;
    state = state.copyWith(busy: true, clearProblem: true);
    try {
      if (!await _ensurePermission()) return;
      final info = await PackageInfo.fromPlatform();
      final server = await _repo.startDuty(
        deviceId: await _device(),
        platform: Platform.isIOS ? 'ios' : 'android',
        deviceName: await _deviceName(),
        appVersion: '${info.version}+${info.buildNumber}',
      );
      _interval = server.intervalSeconds;
      state = state.copyWith(server: server);
      await _startStream();
    } catch (e) {
      state = state.copyWith(problem: AppFailure.from(e));
    } finally {
      state = state.copyWith(busy: false);
    }
  }

  /// End duty: sends what is queued, closes the session, then stops tracking.
  /// The server refuses while a trip is under way (`TRIP_IN_PROGRESS`).
  Future<void> endDuty() async {
    if (state.busy) return;
    state = state.copyWith(busy: true, clearProblem: true);
    try {
      await flush();
      final server = await _repo.endDuty();
      state = state.copyWith(server: server);
      await _stopStream();
    } catch (e) {
      state = state.copyWith(problem: AppFailure.from(e));
    } finally {
      state = state.copyWith(busy: false);
    }
  }

  Future<String?> _deviceName() async {
    try {
      final info = DeviceInfoPlugin();
      if (Platform.isAndroid) {
        final a = await info.androidInfo;
        return '${a.manufacturer} ${a.model}';
      }
      if (Platform.isIOS) return (await info.iosInfo).utsname.machine;
    } catch (_) {}
    return null;
  }

  Future<void> _startStream() async {
    await _positions?.cancel();
    if (!await _ensurePermission()) return;
    _positions = _source.watch(interval: Duration(seconds: _interval.clamp(5, 300))).listen(
      _onPosition,
      onError: (Object e) {
        // GPS switched off or permission withdrawn while on duty.
        final off = e is LocationSourceError && e.access == LocationAccess.serviceOff;
        state = state.copyWith(block: off ? TrackingBlock.serviceOff : TrackingBlock.permissionDenied);
      },
    );
    _flushTimer?.cancel();
    _flushTimer = Timer.periodic(const Duration(seconds: 20), (_) => flush());
    state = state.copyWith(tracking: true);
  }

  Future<void> _stopStream() async {
    await _positions?.cancel();
    _positions = null;
    _flushTimer?.cancel();
    _flushTimer = null;
    if (ref.mounted) state = state.copyWith(tracking: false);
  }

  void _onPosition(LocationPoint point) {
    if (_queue.add(point)) {
      state = state.copyWith(queued: _queue.length, lastFixAt: point.at, lastAccuracy: point.accuracy, block: TrackingBlock.none);
      _persist();
    }
    final last = state.lastSentAt;
    if (last == null || DateTime.now().difference(last).inSeconds >= _interval) flush();
  }

  Future<void> _persist() async => (await _store).setString(_queueKey, _queue.encode());

  /// Sends queued readings in batches of up to 60. Keeps them when offline, to try again later.
  Future<void> flush() async {
    if (_flushing || _queue.isEmpty) return;
    _flushing = true;
    try {
      _queue.prune();
      final device = await _device();
      while (!_queue.isEmpty) {
        final batch = _queue.nextBatch();
        final result = await _repo.reportLocations(device, batch.map((p) => p.toJson()).toList());
        _queue.removeBatch(batch);
        await _persist();
        state = state.copyWith(queued: _queue.length, lastSentAt: DateTime.now(), clearProblem: true);
        if (result.interval != _interval) {
          // The server wants a different pace (for example, a trip was accepted).
          _interval = result.interval;
          if (state.tracking) unawaited(_startStream());
          break;
        }
      }
    } catch (e) {
      final failure = AppFailure.from(e);
      if (const {'NOT_ON_DUTY', 'DEVICE_REPLACED', 'NOT_ALLOWED', 'TRACKING_DISABLED'}.contains(failure.code)) {
        // Duty ended elsewhere: these readings will never be accepted.
        _queue.clear();
        await _persist();
        await _stopStream();
        unawaited(refresh());
      }
      state = state.copyWith(queued: _queue.length, problem: failure);
    } finally {
      _flushing = false;
    }
  }
}
