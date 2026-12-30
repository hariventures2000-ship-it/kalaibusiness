import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:kalai_core/kalai_core.dart';
import 'package:latlong2/latlong.dart';
import 'package:url_launcher/url_launcher.dart';

/// A marker on [KalaiMap]. Only real positions from the server are ever drawn.
class MapPin {
  const MapPin({required this.point, required this.kind, this.label, this.heading, this.onTap, this.stale = false});
  final (double, double) point;
  final MapPinKind kind;
  final String? label;
  final double? heading;
  final VoidCallback? onTap;
  final bool stale;
}

enum MapPinKind { pickup, drop, vehicle }

/// An interactive map with pickup/drop pins, vehicle markers and an optional route line.
/// Fits itself to everything shown. Tiles come from [AppConfig.mapTileUrl].
class KalaiMap extends StatelessWidget {
  const KalaiMap({super.key, required this.pins, this.route = const [], this.fallbackCenter = const (11.0168, 76.9558)});

  final List<MapPin> pins;
  final List<(double, double)> route;

  /// Used only to frame an empty map (Coimbatore). Never drawn as a position.
  final (double, double) fallbackCenter;

  static LatLng _ll((double, double) p) => LatLng(p.$1, p.$2);

  @override
  Widget build(BuildContext context) {
    final coordinates = [...pins.map((p) => _ll(p.point)), ...route.map(_ll)];
    final fit = coordinates.length >= 2
        ? CameraFit.coordinates(coordinates: coordinates, padding: const EdgeInsets.all(56), maxZoom: 16)
        : null;
    return FlutterMap(
      key: ValueKey(coordinates.length),
      options: MapOptions(
        initialCenter: coordinates.isNotEmpty ? coordinates.first : _ll(fallbackCenter),
        initialZoom: coordinates.isNotEmpty ? 14 : 11,
        initialCameraFit: fit,
        interactionOptions: const InteractionOptions(flags: InteractiveFlag.all & ~InteractiveFlag.rotate),
      ),
      children: [
        TileLayer(urlTemplate: AppConfig.mapTileUrl, userAgentPackageName: 'com.kalaibusiness.travels'),
        if (route.length >= 2)
          PolylineLayer(polylines: [
            Polyline(points: route.map(_ll).toList(), strokeWidth: 5, color: KalaiColors.violet.withValues(alpha: 0.85)),
          ]),
        MarkerLayer(
          markers: [
            for (final pin in pins)
              Marker(
                point: _ll(pin.point),
                width: 120,
                height: 64,
                alignment: Alignment.topCenter,
                child: _PinWidget(pin: pin),
              ),
          ],
        ),
        SimpleAttributionLayer(
          builder: (context) => GestureDetector(
            onTap: () => launchUrl(Uri.parse('https://openstreetmap.org/copyright')),
            child: const Text('© OpenStreetMap contributors', style: TextStyle(fontSize: 11)),
          ),
        ),
      ],
    );
  }
}

class _PinWidget extends StatelessWidget {
  const _PinWidget({required this.pin});
  final MapPin pin;

  @override
  Widget build(BuildContext context) {
    final (color, icon) = switch (pin.kind) {
      MapPinKind.pickup => (KalaiColors.success, Icons.trip_origin),
      MapPinKind.drop => (KalaiColors.danger, Icons.flag_rounded),
      MapPinKind.vehicle => (pin.stale ? Colors.grey : KalaiColors.violetDeep, Icons.directions_car_filled_rounded),
    };
    final marker = Container(
      padding: const EdgeInsets.all(7),
      decoration: BoxDecoration(
        color: color,
        shape: BoxShape.circle,
        border: Border.all(color: Colors.white, width: 2.5),
        boxShadow: const [BoxShadow(color: Colors.black26, blurRadius: 6, offset: Offset(0, 2))],
      ),
      child: Icon(icon, size: 18, color: Colors.white),
    );
    return Semantics(
      label: '${pin.kind.name} ${pin.label ?? ''}',
      button: pin.onTap != null,
      child: GestureDetector(
        onTap: pin.onTap,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            if (pin.label != null)
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                margin: const EdgeInsets.only(bottom: 2),
                decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(6), boxShadow: const [BoxShadow(color: Colors.black12, blurRadius: 4)]),
                child: Text(pin.label!, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: KalaiColors.navy)),
              ),
            marker,
          ],
        ),
      ),
    );
  }
}
