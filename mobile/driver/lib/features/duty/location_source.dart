import 'dart:async';
import 'dart:io';
import 'dart:ui' show Color;

import 'package:geolocator/geolocator.dart';
import 'package:kalai_core/kalai_core.dart';

import 'location_queue.dart';

/// Whether this source may produce positions right now.
enum LocationAccess { granted, grantedAlways, serviceOff, denied, deniedForever }

/// Raised on a source's stream when location stops being available mid-duty.
class LocationSourceError implements Exception {
  const LocationSourceError(this.access);
  final LocationAccess access;
}

/// Where the driver app's positions come from.
///
/// [DutyTracker] only talks to this interface: it queues what the source emits and sends it with
/// `driver_report_locations`. Today the only source is the driver's phone ([PhoneGpsSource]).
///
/// The vehicles' Mappls (MapmyIndia) LX15 trackers are a different kind of source: they report to
/// Mappls's servers, not to this phone, so their data would reach Kalai on the server side (a
/// scheduled job that calls the Mappls API with the owner's credentials and records positions next
/// to the phone readings). The owner and customer screens read positions from the database, so
/// they would not change. Nothing for Mappls exists yet, because no Mappls API access or
/// credentials are available. See mobile/README.md, "Mappls trackers".
abstract interface class LocationSource {
  /// Short name, for logs and the driver's status panel.
  String get name;

  /// Checks that location is switched on and allowed, asking for permission if needed.
  Future<LocationAccess> ensureAccess();

  /// Positions while on duty, about every [interval]. Errors are [LocationSourceError].
  Stream<LocationPoint> watch({required Duration interval});

  Future<void> openLocationSettings();
  Future<void> openAppSettings();
}

/// The phone's own GPS, through the OS location service.
///
/// On Android a foreground service with a permanent "on duty" notification keeps positions coming
/// with the screen locked or another app open; on iOS background location mode does the same, with
/// the blue indicator showing. Neither survives a force-stop, a switched-off phone, or the OS (or a
/// phone maker's battery saver) killing the app.
class PhoneGpsSource implements LocationSource {
  const PhoneGpsSource();

  @override
  String get name => 'Phone GPS';

  @override
  Future<LocationAccess> ensureAccess() async {
    if (!await Geolocator.isLocationServiceEnabled()) return LocationAccess.serviceOff;
    var permission = await Geolocator.checkPermission();
    if (permission == LocationPermission.denied) permission = await Geolocator.requestPermission();
    if (permission == LocationPermission.deniedForever) return LocationAccess.deniedForever;
    if (permission == LocationPermission.denied || permission == LocationPermission.unableToDetermine) {
      return LocationAccess.denied;
    }
    // "While in use" works with the foreground service; "always" makes iOS and some Android phones more reliable.
    if (permission == LocationPermission.whileInUse && Platform.isIOS) {
      permission = await Geolocator.requestPermission();
    }
    return permission == LocationPermission.always ? LocationAccess.grantedAlways : LocationAccess.granted;
  }

  @override
  Stream<LocationPoint> watch({required Duration interval}) => Geolocator.getPositionStream(locationSettings: _settings(interval))
      .handleError(
        (Object e) => throw LocationSourceError(e is LocationServiceDisabledException ? LocationAccess.serviceOff : LocationAccess.denied),
      )
      .map(
        (p) => LocationPoint(
          lat: p.latitude,
          lng: p.longitude,
          at: p.timestamp.toUtc(),
          accuracy: p.accuracy,
          heading: p.heading >= 0 ? p.heading : null,
          speedKmh: p.speed >= 0 ? p.speed * 3.6 : null,
          altitude: p.altitude,
        ),
      );

  LocationSettings _settings(Duration interval) {
    if (Platform.isAndroid) {
      return AndroidSettings(
        accuracy: LocationAccuracy.high,
        distanceFilter: 0,
        intervalDuration: interval,
        foregroundNotificationConfig: const ForegroundNotificationConfig(
          notificationTitle: 'Kalai Driver: on duty',
          notificationText: 'Sharing your location with Kalai Travels. End duty in the app to stop.',
          notificationChannelName: 'On-duty location',
          enableWakeLock: true,
          setOngoing: true,
          color: Color(0xFF6D3BE6),
        ),
      );
    }
    if (Platform.isIOS) {
      return AppleSettings(
        accuracy: LocationAccuracy.best,
        distanceFilter: 10,
        activityType: ActivityType.automotiveNavigation,
        pauseLocationUpdatesAutomatically: false,
        allowBackgroundLocationUpdates: true,
        showBackgroundLocationIndicator: true,
      );
    }
    return const LocationSettings(accuracy: LocationAccuracy.high, distanceFilter: 10);
  }

  @override
  Future<void> openLocationSettings() => Geolocator.openLocationSettings();

  @override
  Future<void> openAppSettings() => Geolocator.openAppSettings();
}

/// The source the driver app uses. Tests replace it with a fake.
final locationSourceProvider = Provider<LocationSource>((ref) => const PhoneGpsSource());
