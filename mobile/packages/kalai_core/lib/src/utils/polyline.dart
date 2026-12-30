/// Decodes a Google encoded polyline (as stored in `bookings.route_polyline`) into `(lat, lng)` pairs.
List<(double, double)> decodePolyline(String? encoded) {
  if (encoded == null || encoded.isEmpty) return const [];
  final points = <(double, double)>[];
  var index = 0, lat = 0, lng = 0;
  try {
    while (index < encoded.length) {
      for (var axis = 0; axis < 2; axis++) {
        var shift = 0, result = 0, byte = 0;
        do {
          byte = encoded.codeUnitAt(index++) - 63;
          result |= (byte & 0x1f) << shift;
          shift += 5;
        } while (byte >= 0x20);
        final delta = (result & 1) != 0 ? ~(result >> 1) : result >> 1;
        if (axis == 0) {
          lat += delta;
        } else {
          lng += delta;
        }
      }
      points.add((lat / 1e5, lng / 1e5));
    }
  } on RangeError {
    return const []; // A damaged polyline draws nothing rather than a wrong route.
  }
  return points;
}
