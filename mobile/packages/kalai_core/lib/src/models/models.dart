import '../config/app_config.dart';
import '../utils/json.dart';
import 'enums.dart';

/// A row of `public.profiles`.
class Profile {
  const Profile({
    required this.id,
    required this.fullName,
    this.email,
    this.phone,
    this.address,
    this.avatarUrl,
    this.avatarPath,
    required this.isActive,
    this.preferredLanguage = 'en',
  });

  final String id;
  final String fullName;
  final String? email;
  final String? phone;
  final String? address;
  final String? avatarUrl;
  final String? avatarPath;
  final bool isActive;
  final String preferredLanguage;

  String get displayName => fullName.trim().isNotEmpty ? fullName : (email ?? 'Kalai customer');
  String get initials {
    final parts = displayName.trim().split(RegExp(r'\s+')).where((p) => p.isNotEmpty).toList();
    if (parts.isEmpty) return 'K';
    return (parts.first[0] + (parts.length > 1 ? parts.last[0] : '')).toUpperCase();
  }

  String? get photo => avatarPath != null ? AppConfig.mediaUrl(avatarPath!) : avatarUrl;

  factory Profile.fromJson(Json j) => Profile(
        id: j['id'] as String,
        fullName: (j['full_name'] as String?) ?? '',
        email: j['email'] as String?,
        phone: j['phone'] as String?,
        address: j['address'] as String?,
        avatarUrl: j['avatar_url'] as String?,
        avatarPath: j['avatar_path'] as String?,
        isActive: j['status'] == 'active',
        preferredLanguage: (j['preferred_language'] as String?) ?? 'en',
      );
}

/// The signed-in person and their verified role.
class Account {
  const Account({required this.profile, required this.role});
  final Profile profile;
  final AppRole role;
}

/// A bookable vehicle from `vehicle_catalog()`.
class CatalogVehicle {
  const CatalogVehicle({
    required this.id,
    required this.name,
    required this.group,
    required this.category,
    required this.seats,
    this.bags,
    required this.hasAc,
    required this.features,
    this.description,
    this.image,
    this.pricingModel,
    this.rate,
    this.model,
  });

  final String id;
  final String name;
  final String group;
  final String category;
  final int seats;
  final int? bags;
  final bool hasAc;
  final List<String> features;
  final String? description;
  final String? image;
  final String? pricingModel;
  final double? rate;
  final String? model;

  String get rateLabel => switch (pricingModel) {
        'per_km' => '/ km',
        'hourly' => '/ hour',
        'full_day' => '/ day',
        _ => '',
      };

  factory CatalogVehicle.fromJson(Json j) {
    final images = asStringList(j['images']);
    return CatalogVehicle(
      id: j['id'] as String,
      name: j['name'] as String,
      group: (j['vehicle_group'] as String?) ?? 'car',
      category: (j['category_en'] as String?) ?? '',
      seats: asIntOr0(j['seats']),
      bags: asInt(j['luggage_bags']),
      hasAc: j['has_ac'] == true,
      features: asStringList(j['features']),
      description: j['description_en'] as String?,
      image: images.isEmpty ? null : AppConfig.mediaUrl(images.first),
      pricingModel: j['pricing_model'] as String?,
      rate: asDouble(j['rate']),
      model: j['model'] as String?,
    );
  }
}

class FareLine {
  const FareLine({required this.code, required this.amount, this.label, this.quantity, this.rate});
  final String code;
  final double amount;
  final String? label;
  final double? quantity;
  final double? rate;

  String get title => label ?? _labels[code] ?? code.replaceAll('_', ' ');
  static const _labels = {
    'base': 'Base fare', 'distance': 'Distance', 'extra_km': 'Extra distance', 'driver_allowance': 'Driver allowance',
    'night_charge': 'Night charge', 'hours': 'Hours', 'days': 'Days', 'extra_hours': 'Extra hours', 'stops': 'Extra stops',
    'airport': 'Airport charge', 'tax': 'Tax', 'gst': 'GST', 'permit': 'Permit',
  };

  factory FareLine.fromJson(Json j) => FareLine(
        code: (j['code'] as String?) ?? '',
        amount: asDouble(j['amount']) ?? 0,
        label: j['label'] as String?,
        quantity: asDouble(j['quantity']),
        rate: asDouble(j['rate']),
      );
}

/// The database's fare estimate (`quote_trip`). A `manual` fare means staff will price it.
class Fare {
  const Fare({required this.isManual, required this.lines, this.total, this.tax, this.tollAtActual = false, this.parkingAtActual = false});
  final bool isManual;
  final List<FareLine> lines;
  final double? total;
  final double? tax;
  final bool tollAtActual;
  final bool parkingAtActual;

  factory Fare.fromJson(Json j) => Fare(
        isManual: j['status'] == 'manual',
        lines: asJsonList(j['lines']).map(FareLine.fromJson).toList(),
        total: asDouble(j['total']),
        tax: asDouble(j['tax']),
        tollAtActual: j['toll_at_actual'] == true,
        parkingAtActual: j['parking_at_actual'] == true,
      );
}

/// A row of `public.bookings`, as the customer or the owner reads it.
class Booking {
  const Booking({
    required this.id,
    required this.reference,
    required this.customerId,
    required this.vehicleId,
    required this.vehicleName,
    required this.tripType,
    required this.pickup,
    required this.drop,
    required this.startsAt,
    this.endsAt,
    this.distanceKm,
    required this.passengers,
    required this.contactName,
    required this.contactPhone,
    required this.contactEmail,
    this.requirements,
    required this.status,
    this.statusNote,
    this.estimatedTotal,
    this.finalFare,
    required this.paymentMethod,
    required this.paymentStatus,
    required this.createdAt,
    this.stops = const [],
    this.pickupPoint,
    this.dropPoint,
  });

  final String id;
  final String reference;
  final String customerId;
  final String vehicleId;
  final String vehicleName;
  final TripType tripType;
  final String pickup;
  final String drop;
  final DateTime startsAt;
  final DateTime? endsAt;
  final int? distanceKm;
  final int passengers;
  final String contactName;
  final String contactPhone;
  final String contactEmail;
  final String? requirements;
  final BookingStatus status;
  final String? statusNote;
  final double? estimatedTotal;
  final double? finalFare;
  final PaymentMethod paymentMethod;
  final PaymentStatus paymentStatus;
  final DateTime createdAt;
  final List<String> stops;
  final (double, double)? pickupPoint;
  final (double, double)? dropPoint;

  double? get price => finalFare ?? estimatedTotal;

  factory Booking.fromJson(Json j) => Booking(
        id: j['id'] as String,
        reference: j['reference'] as String,
        customerId: j['customer_id'] as String,
        vehicleId: j['vehicle_id'] as String,
        vehicleName: (j['vehicle_name'] as String?) ?? '',
        tripType: TripType.parse(j['trip_type']),
        pickup: j['pickup_location'] as String,
        drop: j['drop_location'] as String,
        startsAt: asDate(j['starts_at'])!,
        endsAt: asDate(j['ends_at']),
        distanceKm: asInt(j['distance_km']),
        passengers: asIntOr0(j['passenger_count']),
        contactName: (j['contact_name'] as String?) ?? '',
        contactPhone: (j['contact_phone'] as String?) ?? '',
        contactEmail: (j['contact_email'] as String?) ?? '',
        requirements: j['requirements'] as String?,
        status: BookingStatus.parse(j['status']),
        statusNote: j['status_note'] as String?,
        estimatedTotal: asDouble(j['estimated_total']),
        finalFare: asDouble(j['final_fare']),
        paymentMethod: PaymentMethod.parse(j['payment_method']),
        paymentStatus: PaymentStatus.parse(j['payment_status']),
        createdAt: asDate(j['created_at']) ?? DateTime.now(),
        stops: asStringList(j['stops']),
        pickupPoint: _point(j['pickup_lat'], j['pickup_lng']),
        dropPoint: _point(j['drop_lat'], j['drop_lng']),
      );

  static (double, double)? _point(Object? lat, Object? lng) {
    final a = asDouble(lat), b = asDouble(lng);
    return a == null || b == null ? null : (a, b);
  }
}

/// `booking_contact()`: the vehicle and driver the customer may see once assigned.
class BookingContact {
  const BookingContact({this.vehicleName, this.registration, this.driverName, this.driverPhone});
  final String? vehicleName;
  final String? registration;
  final String? driverName;
  final String? driverPhone;

  bool get hasDriver => driverName != null && driverName!.isNotEmpty;

  factory BookingContact.fromJson(Json j) => BookingContact(
        vehicleName: j['vehicle_name'] as String?,
        registration: j['registration_number'] as String?,
        driverName: j['driver_name'] as String?,
        driverPhone: j['driver_phone'] as String?,
      );
}

/// `payment_summary()`.
class PaymentSummary {
  const PaymentSummary({this.price, required this.paid, required this.refunded, this.dueOnline});
  final double? price;
  final double paid;
  final double refunded;
  final double? dueOnline;

  bool get canPayOnline => (dueOnline ?? 0) > 0;

  factory PaymentSummary.fromJson(Json j) => PaymentSummary(
        price: asDouble(j['price']),
        paid: asDouble(j['paid']) ?? 0,
        refunded: asDouble(j['refunded']) ?? 0,
        dueOnline: asDouble(j['due_online']),
      );
}

/// `cancellation_quote()`: whether the customer can cancel now, must ask, or cannot.
class CancellationQuote {
  const CancellationQuote({required this.action, this.fee});
  final String action; // cancel | request | none
  final double? fee;

  factory CancellationQuote.fromJson(Json j) => CancellationQuote(action: (j['action'] as String?) ?? 'none', fee: asDouble(j['fee']));
}

/// A GPS reading as the server returns it.
class GeoReading {
  const GeoReading({required this.lat, required this.lng, this.accuracy, this.heading, this.speedKmh, this.at, this.ageSeconds});
  final double lat;
  final double lng;
  final double? accuracy;
  final double? heading;
  final double? speedKmh;
  final DateTime? at;
  final int? ageSeconds;

  static GeoReading? fromJson(Object? value) {
    final j = asJson(value);
    final lat = asDouble(j['lat']), lng = asDouble(j['lng']);
    if (lat == null || lng == null) return null;
    return GeoReading(
      lat: lat,
      lng: lng,
      accuracy: asDouble(j['accuracy']),
      heading: asDouble(j['heading']),
      speedKmh: asDouble(j['speed']),
      at: asDate(j['at']),
      ageSeconds: asInt(j['age']),
    );
  }
}

/// `trip_tracking()`: what the customer (or owner) may see of one booking's vehicle.
class TripTracking {
  const TripTracking({
    required this.status,
    required this.visible,
    this.visibleFrom,
    required this.ended,
    required this.pickup,
    required this.drop,
    this.pickupPoint,
    this.dropPoint,
    this.location,
    this.distanceToPickupM,
    required this.freshSeconds,
    required this.staleSeconds,
  });

  final BookingStatus status;
  final bool visible;
  final DateTime? visibleFrom;
  final bool ended;
  final String pickup;
  final String drop;
  final (double, double)? pickupPoint;
  final (double, double)? dropPoint;
  final GeoReading? location;
  final double? distanceToPickupM;
  final int freshSeconds;
  final int staleSeconds;

  bool get isFresh => location?.ageSeconds != null && location!.ageSeconds! <= freshSeconds;

  factory TripTracking.fromJson(Json j) {
    final thresholds = asJson(j['thresholds']);
    return TripTracking(
      status: BookingStatus.parse(j['status']),
      visible: j['visible'] == true,
      visibleFrom: asDate(j['visible_from']),
      ended: j['ended'] == true,
      pickup: (j['pickup'] as String?) ?? '',
      drop: (j['drop'] as String?) ?? '',
      pickupPoint: asPoint(j['pickup_point']),
      dropPoint: asPoint(j['drop_point']),
      location: GeoReading.fromJson(j['location']),
      distanceToPickupM: asDouble(j['distance_to_pickup_m']),
      freshSeconds: asInt(thresholds['fresh']) ?? 60,
      staleSeconds: asInt(thresholds['stale']) ?? 300,
    );
  }
}

/// A row of `public.notifications`.
class AppNotification {
  const AppNotification({required this.id, required this.type, required this.data, this.readAt, required this.createdAt});
  final String id;
  final String type;
  final Json data;
  final DateTime? readAt;
  final DateTime createdAt;

  bool get isUnread => readAt == null;

  /// The database stores a type code; the apps word it.
  String get title {
    final ref = (data['reference'] ?? data['number']) as String?;
    final base = _titles[type] ?? _humanize(type);
    return ref == null ? base : '$base · $ref';
  }

  // Codes the database actually writes (private.notify and friends). Others fall back to words.
  static const _titles = {
    'booking_pending': 'Booking received',
    'booking_awaiting_payment': 'Booking waiting for payment',
    'booking_confirmed': 'Booking confirmed',
    'booking_rejected': 'Booking not accepted',
    'booking_cancelled': 'Booking cancelled',
    'booking_vehicle_assigned': 'Vehicle assigned',
    'booking_driver_assigned': 'Driver assigned',
    'booking_driver_accepted': 'Driver accepted your trip',
    'booking_driver_en_route': 'Driver is on the way',
    'booking_driver_arrived': 'Driver has arrived',
    'booking_trip_started': 'Trip started',
    'booking_trip_completed': 'Trip completed',
    'booking_cancellation_requested': 'Cancellation requested',
    'booking_fare_set': 'Final fare set',
    'booking_info_requested': 'More details needed',
    'booking_reminder': 'Pickup reminder',
    'payment_received': 'Payment successful',
    'payment_failed': 'Payment failed',
    'refund_processed': 'Refund processed',
    'refund_failed': 'Refund failed',
    'quotation_sent': 'Quotation received',
    'enquiry_responded': 'Enquiry answered',
    'trip_assigned': 'New trip assigned',
    'trip_unassigned': 'Trip removed',
    'trip_cancelled': 'Trip cancelled',
    'trip_reminder': 'Trip reminder',
    'staff_new_booking': 'New booking',
    'staff_booking_cancelled': 'Booking cancelled',
    'staff_cancellation_requested': 'Cancellation requested',
    'staff_driver_accepted': 'Driver accepted a trip',
    'staff_driver_declined': 'Driver declined a trip',
    'staff_trip_completed': 'Trip completed',
    'staff_trip_issue': 'Driver reported a problem',
    'staff_payment_received': 'Payment received',
    'staff_payment_failed': 'Payment failed',
    'staff_new_enquiry': 'New enquiry',
    'staff_quotation_accepted': 'Quotation accepted',
    'staff_quotation_declined': 'Quotation declined',
    'eco_order_placed': 'Order placed',
    'eco_payment_received': 'Order payment received',
    'eco_refund_processed': 'Order refund processed',
    'eco_shipment_updated': 'Delivery details updated',
    'eco_order_confirmed': 'Order confirmed',
    'eco_order_processing': 'Order being prepared',
    'eco_order_packed': 'Order packed',
    'eco_order_shipped': 'Order shipped',
    'eco_order_out_for_delivery': 'Out for delivery',
    'eco_order_delivered': 'Order delivered',
    'eco_order_cancelled': 'Order cancelled',
    'eco_order_cancellation_requested': 'Cancellation requested',
    'eco_order_payment_failed': 'Order payment failed',
    'eco_order_refund_initiated': 'Refund started',
    'eco_order_refunded': 'Order refunded',
    'staff_eco_order': 'New store order',
    'staff_eco_cancelled': 'Store order cancelled',
    'staff_eco_cancellation_requested': 'Store cancellation requested',
    'staff_eco_low_stock': 'Stock running low',
    'staff_eco_out_of_stock': 'Out of stock',
    'staff_eco_refund_needed': 'Refund needed',
    'staff_eco_refund_failed': 'Refund failed',
  };

  factory AppNotification.fromJson(Json j) => AppNotification(
        id: j['id'] as String,
        type: (j['type'] as String?) ?? '',
        data: asJson(j['data']),
        readAt: asDate(j['read_at']),
        createdAt: asDate(j['created_at']) ?? DateTime.now(),
      );
}

/// Turns a code like `staff_new_booking` into words when no title is known.
String _humanize(String code) {
  final words = code.replaceFirst(RegExp(r'^staff_'), '').split('_').where((w) => w.isNotEmpty).join(' ');
  return words.isEmpty ? 'Update' : words[0].toUpperCase() + words.substring(1);
}
