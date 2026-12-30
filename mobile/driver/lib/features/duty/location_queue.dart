import 'dart:convert';

/// One GPS reading in the shape `driver_report_locations` expects:
/// `{lat, lng, at (UTC ISO-8601), accuracy (m), heading (°), speed (km/h), altitude (m)}`.
class LocationPoint {
  const LocationPoint({required this.lat, required this.lng, required this.at, this.accuracy, this.heading, this.speedKmh, this.altitude});

  final double lat;
  final double lng;
  final DateTime at;
  final double? accuracy;
  final double? heading;
  final double? speedKmh;
  final double? altitude;

  /// Rejects readings the server would drop anyway, so they are not queued.
  bool get isValid =>
      lat.isFinite && lng.isFinite && lat.abs() <= 90 && lng.abs() <= 180 && !(lat == 0 && lng == 0) && (accuracy == null || accuracy! <= 2000);

  Map<String, dynamic> toJson() => {
        'lat': double.parse(lat.toStringAsFixed(6)),
        'lng': double.parse(lng.toStringAsFixed(6)),
        'at': at.toUtc().toIso8601String(),
        if (accuracy != null && accuracy! >= 0) 'accuracy': double.parse(accuracy!.toStringAsFixed(1)),
        if (heading != null && heading! >= 0 && heading! < 360) 'heading': double.parse(heading!.toStringAsFixed(1)),
        if (speedKmh != null && speedKmh! >= 0 && speedKmh! < 400) 'speed': double.parse(speedKmh!.toStringAsFixed(1)),
        if (altitude != null) 'altitude': double.parse(altitude!.toStringAsFixed(1)),
      };

  static LocationPoint? fromJson(Map<String, dynamic> j) {
    final at = DateTime.tryParse('${j['at']}');
    final lat = (j['lat'] as num?)?.toDouble();
    final lng = (j['lng'] as num?)?.toDouble();
    if (at == null || lat == null || lng == null) return null;
    return LocationPoint(
      lat: lat,
      lng: lng,
      at: at,
      accuracy: (j['accuracy'] as num?)?.toDouble(),
      heading: (j['heading'] as num?)?.toDouble(),
      speedKmh: (j['speed'] as num?)?.toDouble(),
      altitude: (j['altitude'] as num?)?.toDouble(),
    );
  }
}

/// Readings waiting to be sent, oldest first. Survives restarts (see [encode]/[decode]).
///
/// - A reading with the same or an earlier time than the newest queued one is ignored (no duplicates).
/// - Readings older than [maxAge] are dropped: the server refuses anything older than 12 hours.
/// - At most [capacity] readings are kept; the oldest go first when the phone is offline for long.
/// The server also drops duplicates and replays, so a batch sent twice after a lost reply is harmless.
class LocationQueue {
  LocationQueue({this.capacity = 1500, this.maxAge = const Duration(hours: 11, minutes: 30)});

  final int capacity;
  final Duration maxAge;
  final List<LocationPoint> _points = [];

  int get length => _points.length;
  bool get isEmpty => _points.isEmpty;
  List<LocationPoint> get points => List.unmodifiable(_points);

  /// Returns true when the reading was queued.
  bool add(LocationPoint point) {
    if (!point.isValid) return false;
    if (_points.isNotEmpty && !point.at.isAfter(_points.last.at)) return false;
    _points.add(point);
    if (_points.length > capacity) _points.removeRange(0, _points.length - capacity);
    return true;
  }

  /// Drops readings the server would refuse as too old.
  void prune({DateTime? now}) {
    final limit = (now ?? DateTime.now()).subtract(maxAge);
    _points.removeWhere((p) => p.at.isBefore(limit));
  }

  /// The next batch to send (up to 60, the server's limit).
  List<LocationPoint> nextBatch([int max = 60]) => _points.take(max).toList();

  /// Removes a batch once the server has answered for it.
  void removeBatch(List<LocationPoint> sent) {
    if (sent.isEmpty) return;
    final last = sent.last.at;
    _points.removeWhere((p) => !p.at.isAfter(last));
  }

  void clear() => _points.clear();

  String encode() => jsonEncode(_points.map((p) => p.toJson()).toList());

  void decode(String? raw) {
    _points.clear();
    if (raw == null || raw.isEmpty) return;
    try {
      final list = jsonDecode(raw) as List;
      for (final item in list) {
        final p = item is Map ? LocationPoint.fromJson(Map<String, dynamic>.from(item)) : null;
        if (p != null) add(p);
      }
    } catch (_) {
      _points.clear(); // A damaged queue is discarded rather than sending wrong data.
    }
  }
}
