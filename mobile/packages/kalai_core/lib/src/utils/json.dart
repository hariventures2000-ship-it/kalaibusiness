/// Small, forgiving readers for JSON coming from Postgres (numerics may arrive as strings).
typedef Json = Map<String, dynamic>;

double? asDouble(Object? value) => switch (value) {
      null => null,
      num v => v.toDouble(),
      String v => double.tryParse(v),
      _ => null,
    };

int? asInt(Object? value) => switch (value) {
      null => null,
      int v => v,
      num v => v.toInt(),
      String v => int.tryParse(v) ?? double.tryParse(v)?.toInt(),
      _ => null,
    };

int asIntOr0(Object? value) => asInt(value) ?? 0;

DateTime? asDate(Object? value) => value is String ? DateTime.tryParse(value)?.toLocal() : null;

String? asString(Object? value) => value?.toString();

List<String> asStringList(Object? value) => value is List ? value.whereType<Object>().map((e) => e.toString()).toList() : const [];

Json asJson(Object? value) => value is Map ? Map<String, dynamic>.from(value) : <String, dynamic>{};

List<Json> asJsonList(Object? value) => value is List ? value.whereType<Map>().map(Map<String, dynamic>.from).toList() : <Json>[];

/// A `[lat, lng]` pair as Postgres returns it.
(double, double)? asPoint(Object? value) {
  if (value is! List || value.length != 2) return null;
  final lat = asDouble(value[0]);
  final lng = asDouble(value[1]);
  return lat == null || lng == null ? null : (lat, lng);
}
