import 'package:flutter/material.dart' show Color, IconData, Icons;

import '../utils/json.dart';

/// The three Kalai Agency businesses, with the slugs the database uses (`public.businesses`).
enum Business {
  travels('kalai-travels', 'Kalai Travels', 'Travel', Icons.directions_car_filled_rounded, Color(0xFF8B5CF6)),
  ecoPlates('kalai-eco-plates', 'Kalai Eco Plates', 'Sustainable products', Icons.eco_rounded, Color(0xFF16A34A)),
  construction('kalai-construction', 'Kalai Construction', 'Construction', Icons.apartment_rounded, Color(0xFFF59E0B));

  const Business(this.slug, this.name, this.sector, this.icon, this.color);
  final String slug;
  final String name;
  final String sector;
  final IconData icon;
  final Color color;

  static Business? parse(Object? slug) {
    for (final b in values) {
      if (b.slug == slug) return b;
    }
    return null;
  }
}

// ============================================================== Kalai Eco Plates

/// Store order states (`public.eco_order_status`).
enum EcoOrderStatus {
  pendingPayment('pending_payment', 'Waiting for payment'),
  paymentFailed('payment_failed', 'Payment failed'),
  confirmed('confirmed', 'Confirmed'),
  processing('processing', 'Being prepared'),
  packed('packed', 'Packed'),
  shipped('shipped', 'Shipped'),
  outForDelivery('out_for_delivery', 'Out for delivery'),
  delivered('delivered', 'Delivered'),
  cancellationRequested('cancellation_requested', 'Cancellation requested'),
  cancelled('cancelled', 'Cancelled'),
  refundInitiated('refund_initiated', 'Refund started'),
  refunded('refunded', 'Refunded'),
  unknown('unknown', 'Unknown');

  const EcoOrderStatus(this.db, this.label);
  final String db;
  final String label;

  static EcoOrderStatus parse(Object? value) =>
      values.firstWhere((s) => s.db == value, orElse: () => EcoOrderStatus.unknown);

  /// The steps a customer follows, as on the website's order page.
  static const steps = [confirmed, processing, packed, shipped, outForDelivery, delivered];

  bool get isClosed => const {delivered, cancelled, refundInitiated, refunded}.contains(this);

  /// Where the owner may move an order next. Mirrors `eco_set_order_status`, which decides.
  List<EcoOrderStatus> get ownerNext => switch (this) {
        pendingPayment || paymentFailed => const [cancelled],
        confirmed => const [processing, packed, cancelled],
        processing => const [packed, cancelled],
        packed => const [shipped, cancelled],
        shipped => const [outForDelivery, delivered],
        outForDelivery => const [delivered],
        cancellationRequested => const [cancelled, confirmed, processing],
        _ => const [],
      };

  Color get color => switch (this) {
        pendingPayment || cancellationRequested => const Color(0xFFF59E0B),
        paymentFailed || cancelled => const Color(0xFFDC2626),
        delivered => const Color(0xFF16A34A),
        refundInitiated || refunded => const Color(0xFF64748B),
        _ => const Color(0xFF8B5CF6),
      };
}

class EcoCategory {
  const EcoCategory({required this.id, required this.slug, required this.name, this.imagePath, this.parentId});
  final String id;
  final String slug;
  final String name;
  final String? imagePath;
  final String? parentId;

  factory EcoCategory.fromJson(Json j) => EcoCategory(
        id: j['id'] as String,
        slug: j['slug'] as String,
        name: (j['name_en'] as String?) ?? '',
        imagePath: j['image_path'] as String?,
        parentId: j['parent_id'] as String?,
      );
}

/// A product in a grid, as `eco_search` returns it.
class EcoProductCard {
  const EcoProductCard({
    required this.id,
    required this.slug,
    required this.name,
    this.shortDescription,
    this.categoryName,
    required this.price,
    this.compareAtPrice,
    required this.inStock,
    required this.variantCount,
    this.singleVariantId,
    this.rating = 0,
    this.ratingCount = 0,
    this.imagePath,
    this.isBestSeller = false,
    this.isNew = false,
  });

  final String id;
  final String slug;
  final String name;
  final String? shortDescription;
  final String? categoryName;
  final double price;
  final double? compareAtPrice;
  final bool inStock;
  final int variantCount;
  final String? singleVariantId;
  final double rating;
  final int ratingCount;
  final String? imagePath;
  final bool isBestSeller;
  final bool isNew;

  bool get onSale => compareAtPrice != null && compareAtPrice! > price;

  factory EcoProductCard.fromJson(Json j) => EcoProductCard(
        id: j['id'] as String,
        slug: j['slug'] as String,
        name: (j['name_en'] as String?) ?? '',
        shortDescription: j['short_description'] as String?,
        categoryName: j['category_name'] as String?,
        price: asDouble(j['price']) ?? 0,
        compareAtPrice: asDouble(j['compare_at_price']),
        inStock: j['in_stock'] == true,
        variantCount: asIntOr0(j['variant_count']),
        singleVariantId: j['single_variant_id'] as String?,
        rating: asDouble(j['rating_average']) ?? 0,
        ratingCount: asIntOr0(j['rating_count']),
        imagePath: j['image_path'] as String?,
        isBestSeller: j['is_best_seller'] == true,
        isNew: j['is_new_arrival'] == true,
      );
}

class EcoVariant {
  const EcoVariant({
    required this.id,
    required this.sku,
    required this.name,
    this.size,
    this.packSize,
    required this.price,
    this.compareAtPrice,
    required this.stock,
    required this.minQuantity,
    this.maxQuantity,
  });

  final String id;
  final String sku;
  final String name;
  final String? size;
  final int? packSize;
  final double price;
  final double? compareAtPrice;
  final int stock;
  final int minQuantity;
  final int? maxQuantity;

  bool get available => stock > 0 && stock >= minQuantity;

  /// The most that can be ordered: the stock, capped by the product's own maximum.
  int get maxOrder => maxQuantity == null ? stock : (stock < maxQuantity! ? stock : maxQuantity!);

  factory EcoVariant.fromJson(Json j) => EcoVariant(
        id: j['id'] as String,
        sku: (j['sku'] as String?) ?? '',
        name: (j['name'] as String?) ?? '',
        size: j['size'] as String?,
        packSize: asInt(j['pack_size']),
        price: asDouble(j['price']) ?? 0,
        compareAtPrice: asDouble(j['compare_at_price']),
        stock: asIntOr0(j['stock']),
        minQuantity: asInt(j['min_quantity']) ?? 1,
        maxQuantity: asInt(j['max_quantity']),
      );
}

class EcoReview {
  const EcoReview({required this.name, required this.rating, this.title, required this.body, required this.verified, this.createdAt});
  final String name;
  final int rating;
  final String? title;
  final String body;
  final bool verified;
  final DateTime? createdAt;

  factory EcoReview.fromJson(Json j) => EcoReview(
        name: (j['reviewer_name'] as String?) ?? '',
        rating: asIntOr0(j['rating']),
        title: j['title'] as String?,
        body: (j['body'] as String?) ?? '',
        verified: j['is_verified'] == true,
        createdAt: asDate(j['created_at']),
      );
}

/// A product page: details, packs and pictures.
class EcoProduct {
  const EcoProduct({
    required this.id,
    required this.slug,
    required this.name,
    this.brand,
    this.shortDescription,
    this.description,
    this.material,
    this.productType,
    this.ecoInfo,
    this.certifications,
    this.specifications,
    this.categoryName,
    required this.rating,
    required this.ratingCount,
    required this.variants,
    required this.images,
  });

  final String id;
  final String slug;
  final String name;
  final String? brand;
  final String? shortDescription;
  final String? description;
  final String? material;
  final String? productType;
  final String? ecoInfo;
  final String? certifications;
  final String? specifications;
  final String? categoryName;
  final double rating;
  final int ratingCount;
  final List<EcoVariant> variants;
  final List<String> images;

  factory EcoProduct.fromJson(Json j) {
    final variants = asJsonList(j['variants']).map(EcoVariant.fromJson).toList()..sort((a, b) => a.price.compareTo(b.price));
    final images = asJsonList(j['images'])..sort((a, b) => asIntOr0(a['sort_order']).compareTo(asIntOr0(b['sort_order'])));
    return EcoProduct(
      id: j['id'] as String,
      slug: j['slug'] as String,
      name: (j['name_en'] as String?) ?? '',
      brand: j['brand'] as String?,
      shortDescription: j['short_description'] as String?,
      description: j['description'] as String?,
      material: j['material'] as String?,
      productType: j['product_type'] as String?,
      ecoInfo: j['eco_info'] as String?,
      certifications: j['certifications'] as String?,
      specifications: j['specifications'] as String?,
      categoryName: asJson(j['category'])['name_en'] as String?,
      rating: asDouble(j['rating_average']) ?? 0,
      ratingCount: asIntOr0(j['rating_count']),
      variants: variants,
      images: images.map((i) => i['path'] as String).toList(),
    );
  }
}

/// One line of the database's price for a cart (`eco_cart_quote`).
class EcoQuoteLine {
  const EcoQuoteLine({
    required this.variantId,
    this.productName,
    this.variantName,
    this.slug,
    this.imagePath,
    this.unitPrice,
    required this.quantity,
    required this.lineTotal,
    required this.stock,
    this.issue,
  });

  final String variantId;
  final String? productName;
  final String? variantName;
  final String? slug;
  final String? imagePath;
  final double? unitPrice;
  final int quantity;
  final double lineTotal;
  final int stock;

  /// UNAVAILABLE, OUT_OF_STOCK, BELOW_MINIMUM or ABOVE_MAXIMUM.
  final String? issue;

  String? get issueText => switch (issue) {
        'UNAVAILABLE' => 'No longer available',
        'OUT_OF_STOCK' => stock > 0 ? 'Only $stock left' : 'Out of stock',
        'BELOW_MINIMUM' => 'Below the minimum order',
        'ABOVE_MAXIMUM' => 'Above the maximum per order',
        _ => null,
      };

  factory EcoQuoteLine.fromJson(Json j) => EcoQuoteLine(
        variantId: j['variant_id'] as String,
        productName: j['product_name'] as String?,
        variantName: j['variant_name'] as String?,
        slug: j['slug'] as String?,
        imagePath: j['image_path'] as String?,
        unitPrice: asDouble(j['unit_price']),
        quantity: asIntOr0(j['quantity']),
        lineTotal: asDouble(j['line_total']) ?? 0,
        stock: asIntOr0(j['stock']),
        issue: j['issue'] as String?,
      );
}

/// What the database says the cart costs. The app never calculates prices itself.
class EcoQuote {
  const EcoQuote({
    required this.lines,
    required this.subtotal,
    required this.discount,
    required this.shipping,
    required this.taxTotal,
    required this.total,
    required this.pricesIncludeGst,
    this.couponError,
    required this.deliverable,
    required this.deliveryDays,
    required this.codAvailable,
    required this.onlineAvailable,
    this.freeShippingThreshold,
    required this.storeEnabled,
  });

  final List<EcoQuoteLine> lines;
  final double subtotal;
  final double discount;
  final double shipping;
  final double taxTotal;
  final double total;
  final bool pricesIncludeGst;
  final String? couponError;
  final bool deliverable;
  final int deliveryDays;
  final bool codAvailable;
  final bool onlineAvailable;
  final double? freeShippingThreshold;
  final bool storeEnabled;

  bool get isEmpty => lines.isEmpty;
  bool get hasIssues => lines.any((l) => l.issue != null);
  int get itemCount => lines.fold(0, (sum, l) => sum + l.quantity);

  factory EcoQuote.fromJson(Json j) => EcoQuote(
        lines: asJsonList(j['lines']).map(EcoQuoteLine.fromJson).toList(),
        subtotal: asDouble(j['subtotal']) ?? 0,
        discount: asDouble(j['discount']) ?? 0,
        shipping: asDouble(j['shipping']) ?? 0,
        taxTotal: asDouble(j['tax_total']) ?? 0,
        total: asDouble(j['total']) ?? 0,
        pricesIncludeGst: j['prices_include_gst'] != false,
        couponError: asJson(j['coupon'])['error'] as String?,
        deliverable: j['deliverable'] != false,
        deliveryDays: asInt(j['delivery_days']) ?? 5,
        codAvailable: j['cod_available'] == true,
        onlineAvailable: j['online_available'] != false,
        freeShippingThreshold: asDouble(j['free_shipping_threshold']),
        storeEnabled: j['store_enabled'] != false,
      );
}

/// A saved delivery address (`public.eco_addresses`, the customer's own rows).
class EcoAddress {
  const EcoAddress({
    this.id,
    required this.fullName,
    required this.phone,
    required this.line1,
    this.line2,
    required this.city,
    this.district,
    required this.state,
    required this.postalCode,
    this.kind = 'home',
    this.isDefault = false,
  });

  final String? id;
  final String fullName;
  final String phone;
  final String line1;
  final String? line2;
  final String city;
  final String? district;
  final String state;
  final String postalCode;
  final String kind;
  final bool isDefault;

  String get oneLine =>
      [line1, line2, city, district, state, postalCode].where((p) => p != null && p.trim().isNotEmpty).join(', ');

  factory EcoAddress.fromJson(Json j) => EcoAddress(
        id: j['id'] as String?,
        fullName: (j['full_name'] as String?) ?? '',
        phone: (j['phone'] as String?) ?? '',
        line1: (j['line1'] as String?) ?? '',
        line2: j['line2'] as String?,
        city: (j['city'] as String?) ?? '',
        district: j['district'] as String?,
        state: (j['state'] as String?) ?? '',
        postalCode: (j['postal_code'] as String?) ?? '',
        kind: (j['kind'] as String?) ?? 'home',
        isDefault: j['is_default'] == true,
      );

  /// The columns a customer may write. `user_id` is filled in by the database.
  Json toRow() => {
        'full_name': fullName.trim(),
        'phone': phone.trim(),
        'line1': line1.trim(),
        'line2': (line2?.trim().isEmpty ?? true) ? null : line2!.trim(),
        'city': city.trim(),
        'district': (district?.trim().isEmpty ?? true) ? null : district!.trim(),
        'state': state.trim(),
        'postal_code': postalCode.trim(),
        'kind': kind,
        'is_default': isDefault,
      };
}

class EcoOrderItem {
  const EcoOrderItem({required this.productName, required this.variantName, this.imagePath, required this.unitPrice, required this.quantity, required this.lineTotal, this.productId});
  final String productName;
  final String variantName;
  final String? imagePath;
  final double unitPrice;
  final int quantity;
  final double lineTotal;
  final String? productId;

  factory EcoOrderItem.fromJson(Json j) => EcoOrderItem(
        productName: (j['product_name'] as String?) ?? '',
        variantName: (j['variant_name'] as String?) ?? '',
        imagePath: j['image_path'] as String?,
        unitPrice: asDouble(j['unit_price']) ?? 0,
        quantity: asIntOr0(j['quantity']),
        lineTotal: asDouble(j['line_total']) ?? 0,
        productId: j['product_id'] as String?,
      );
}

class EcoStatusChange {
  const EcoStatusChange({required this.status, this.note, required this.at});
  final EcoOrderStatus status;
  final String? note;
  final DateTime at;

  factory EcoStatusChange.fromJson(Json j) =>
      EcoStatusChange(status: EcoOrderStatus.parse(j['status']), note: j['note'] as String?, at: asDate(j['created_at']) ?? DateTime.now());
}

/// A store order. The list fills the summary fields; the order page adds items and history.
class EcoOrder {
  const EcoOrder({
    required this.id,
    required this.number,
    required this.status,
    required this.paymentMethod,
    required this.paymentStatus,
    required this.total,
    required this.createdAt,
    this.subtotal = 0,
    this.discount = 0,
    this.shipping = 0,
    this.taxTotal = 0,
    this.address = const {},
    this.contactEmail,
    this.contactPhone,
    this.notes,
    this.courier,
    this.trackingNumber,
    this.trackingUrl,
    this.estimatedDelivery,
    this.cancelReason,
    this.expiresAt,
    this.items = const [],
    this.history = const [],
    this.itemCount = 0,
  });

  final String id;
  final String number;
  final EcoOrderStatus status;
  final String paymentMethod;
  final String paymentStatus;
  final double total;
  final DateTime createdAt;
  final double subtotal;
  final double discount;
  final double shipping;
  final double taxTotal;
  final Json address;
  final String? contactEmail;
  final String? contactPhone;
  final String? notes;
  final String? courier;
  final String? trackingNumber;
  final String? trackingUrl;
  final DateTime? estimatedDelivery;
  final String? cancelReason;
  final DateTime? expiresAt;
  final List<EcoOrderItem> items;
  final List<EcoStatusChange> history;
  final int itemCount;

  bool get isCod => paymentMethod == 'cod';
  bool get isPaid => paymentStatus == 'paid';

  /// An online order still waiting for (or after a failed) payment can be paid now.
  bool get canPay => !isCod && !isPaid && (status == EcoOrderStatus.pendingPayment || status == EcoOrderStatus.paymentFailed);

  /// As `eco_cancel_order` allows: before payment, or before packing.
  bool get canCancel => const {
        EcoOrderStatus.pendingPayment,
        EcoOrderStatus.paymentFailed,
        EcoOrderStatus.confirmed,
        EcoOrderStatus.processing,
      }.contains(status);

  String get customerName => (address['full_name'] as String?) ?? '';
  String get addressLine => [address['line1'], address['line2'], address['city'], address['district'], address['state'], address['postal_code']]
      .whereType<String>()
      .where((p) => p.trim().isNotEmpty)
      .join(', ');

  factory EcoOrder.fromJson(Json j) {
    final items = asJsonList(j['items']);
    final history = asJsonList(j['history']).map(EcoStatusChange.fromJson).toList()..sort((a, b) => a.at.compareTo(b.at));
    return EcoOrder(
      id: j['id'] as String,
      number: (j['number'] as String?) ?? '',
      status: EcoOrderStatus.parse(j['status']),
      paymentMethod: (j['payment_method'] as String?) ?? 'online',
      paymentStatus: (j['payment_status'] as String?) ?? 'unpaid',
      total: asDouble(j['total']) ?? 0,
      createdAt: asDate(j['created_at']) ?? DateTime.now(),
      subtotal: asDouble(j['subtotal']) ?? 0,
      discount: asDouble(j['discount']) ?? 0,
      shipping: asDouble(j['shipping']) ?? 0,
      taxTotal: asDouble(j['tax_total']) ?? 0,
      address: asJson(j['shipping_address']),
      contactEmail: j['contact_email'] as String?,
      contactPhone: j['contact_phone'] as String?,
      notes: j['notes'] as String?,
      courier: j['courier'] as String?,
      trackingNumber: j['tracking_number'] as String?,
      trackingUrl: j['tracking_url'] as String?,
      estimatedDelivery: asDate(j['estimated_delivery']),
      cancelReason: j['cancel_reason'] as String?,
      expiresAt: asDate(j['expires_at']),
      items: items.where((i) => i.containsKey('product_name')).map(EcoOrderItem.fromJson).toList(),
      history: history,
      itemCount: items.fold(0, (sum, i) => sum + asIntOr0(i['quantity'])),
    );
  }
}

/// The owner's store figures (`eco_dashboard`).
class EcoDashboard {
  const EcoDashboard({
    required this.salesTotal,
    required this.salesMonth,
    required this.salesToday,
    required this.codToCollect,
    required this.ordersToday,
    required this.awaitingPayment,
    required this.pending,
    required this.processing,
    required this.shipping,
    required this.delivered,
    required this.cancellationRequested,
    required this.lowStock,
    required this.outOfStock,
    required this.openEnquiries,
    required this.reviewsWaiting,
    required this.lowStockItems,
    required this.months,
  });

  final double salesTotal;
  final double salesMonth;
  final double salesToday;
  final double codToCollect;
  final int ordersToday;
  final int awaitingPayment;
  final int pending;
  final int processing;
  final int shipping;
  final int delivered;
  final int cancellationRequested;
  final int lowStock;
  final int outOfStock;
  final int openEnquiries;
  final int reviewsWaiting;
  final List<EcoStockItem> lowStockItems;
  final List<(String month, double sales, int orders)> months;

  int get needsAction => pending + cancellationRequested;

  factory EcoDashboard.fromJson(Json j) {
    final sales = asJson(j['sales']);
    final orders = asJson(j['orders']);
    final stock = asJson(j['stock']);
    return EcoDashboard(
      salesTotal: asDouble(sales['total']) ?? 0,
      salesMonth: asDouble(sales['month']) ?? 0,
      salesToday: asDouble(sales['today']) ?? 0,
      codToCollect: asDouble(sales['cod_to_collect']) ?? 0,
      ordersToday: asIntOr0(orders['today']),
      awaitingPayment: asIntOr0(orders['awaiting_payment']),
      pending: asIntOr0(orders['pending']),
      processing: asIntOr0(orders['processing']),
      shipping: asIntOr0(orders['shipping']),
      delivered: asIntOr0(orders['delivered']),
      cancellationRequested: asIntOr0(orders['cancellation_requested']),
      lowStock: asIntOr0(stock['low']),
      outOfStock: asIntOr0(stock['out']),
      openEnquiries: asIntOr0(j['enquiries']),
      reviewsWaiting: asIntOr0(j['reviews_waiting']),
      lowStockItems: asJsonList(j['low_stock']).map(EcoStockItem.fromDashboard).toList(),
      months: asJsonList(j['months']).map((m) => ((m['month'] as String?) ?? '', asDouble(m['sales']) ?? 0, asIntOr0(m['orders']))).toList(),
    );
  }
}

/// One pack's stock, for the owner.
class EcoStockItem {
  const EcoStockItem({required this.variantId, required this.product, required this.variant, required this.sku, required this.stock, required this.threshold});
  final String variantId;
  final String product;
  final String variant;
  final String sku;
  final int stock;
  final int threshold;

  bool get isOut => stock <= 0;
  bool get isLow => stock > 0 && stock <= threshold;

  factory EcoStockItem.fromDashboard(Json j) => EcoStockItem(
        variantId: j['id'] as String,
        product: (j['product'] as String?) ?? '',
        variant: (j['variant'] as String?) ?? '',
        sku: (j['sku'] as String?) ?? '',
        stock: asIntOr0(j['stock']),
        threshold: asIntOr0(j['low_stock_threshold']),
      );

  factory EcoStockItem.fromRow(Json j) => EcoStockItem(
        variantId: j['id'] as String,
        product: (asJson(j['product'])['name_en'] as String?) ?? '',
        variant: (j['name'] as String?) ?? '',
        sku: (j['sku'] as String?) ?? '',
        stock: asIntOr0(j['stock']),
        threshold: asIntOr0(j['low_stock_threshold']),
      );
}

// ============================================================== enquiries and quotations

/// A row of `public.customer_enquiries`: an enquiry or a quotation request for any business.
/// Customers read their own rows; the owner reads all of them.
class Enquiry {
  const Enquiry({
    required this.id,
    this.business,
    required this.kind,
    required this.name,
    required this.email,
    required this.phone,
    required this.subject,
    required this.message,
    required this.status,
    this.response,
    this.respondedAt,
    this.quoteAmount,
    this.quoteDetails,
    this.quoteValidUntil,
    this.quoteStatus,
    required this.createdAt,
    this.customerId,
  });

  final String id;
  final Business? business;
  final String kind;
  final String name;
  final String email;
  final String phone;
  final String subject;
  final String message;

  /// new, in_progress, responded, closed.
  final String status;
  final String? response;
  final DateTime? respondedAt;
  final double? quoteAmount;
  final String? quoteDetails;
  final DateTime? quoteValidUntil;

  /// sent, accepted, declined.
  final String? quoteStatus;
  final DateTime createdAt;
  final String? customerId;

  bool get isQuotation => kind == 'quotation';
  String get businessName => business?.name ?? 'General enquiry';

  String get statusLabel => switch (status) {
        'new' => 'New',
        'in_progress' => 'In progress',
        'responded' => 'Answered',
        'closed' => 'Closed',
        _ => status,
      };

  bool get quoteExpired {
    final until = quoteValidUntil;
    if (until == null) return false;
    final today = DateTime.now();
    return DateTime(until.year, until.month, until.day).isBefore(DateTime(today.year, today.month, today.day));
  }

  /// The customer may accept or decline a quotation that is sent and still valid.
  bool get canAnswerQuote => quoteStatus == 'sent' && !quoteExpired;

  static const statuses = ['new', 'in_progress', 'responded', 'closed'];

  factory Enquiry.fromJson(Json j) => Enquiry(
        id: j['id'] as String,
        business: Business.parse(j['business_slug']),
        kind: (j['kind'] as String?) ?? 'enquiry',
        name: (j['name'] as String?) ?? '',
        email: (j['email'] as String?) ?? '',
        phone: (j['phone'] as String?) ?? '',
        subject: (j['subject'] as String?) ?? '',
        message: (j['message'] as String?) ?? '',
        status: (j['status'] as String?) ?? 'new',
        response: j['response'] as String?,
        respondedAt: asDate(j['responded_at']),
        quoteAmount: asDouble(j['quote_amount']),
        quoteDetails: j['quote_details'] as String?,
        quoteValidUntil: asDate(j['quote_valid_until']),
        quoteStatus: j['quote_status'] as String?,
        createdAt: asDate(j['created_at']) ?? DateTime.now(),
        customerId: j['customer_id'] as String?,
      );
}

/// A published construction project (`public.projects`), shown to customers by the owner's choice.
class ConstructionProject {
  const ConstructionProject({required this.id, required this.title, this.description, this.category, this.location, required this.status, this.images = const []});
  final String id;
  final String title;
  final String? description;
  final String? category;
  final String? location;
  final String status;
  final List<String> images;

  factory ConstructionProject.fromJson(Json j) => ConstructionProject(
        id: j['id'] as String,
        title: (j['title_en'] as String?) ?? '',
        description: j['description_en'] as String?,
        category: j['category'] as String?,
        location: j['location'] as String?,
        status: (j['status'] as String?) ?? 'completed',
        images: asJsonList(j['project_images']).map((i) => i['path'] as String).toList(),
      );
}
