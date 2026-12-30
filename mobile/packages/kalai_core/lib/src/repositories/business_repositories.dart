import 'dart:convert';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:http/http.dart' as http;
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:uuid/uuid.dart';

import '../config/app_config.dart';
import '../models/business_models.dart';
import '../providers.dart';
import '../utils/app_failure.dart';
import '../utils/json.dart';

Future<T> _guard<T>(Future<T> Function() body) async {
  try {
    return await body();
  } catch (error) {
    throw AppFailure.from(error);
  }
}

/// Calls the website's mobile routes (`/api/mobile/...`) with the person's Supabase access token.
/// They do the few steps that need server secrets (Razorpay) or server-only email.
class SiteApi {
  SiteApi(this.client, {http.Client? httpClient}) : _http = httpClient ?? http.Client();
  final SupabaseClient client;
  final http.Client _http;

  Future<Json> post(String path, Json payload) async {
    final token = client.auth.currentSession?.accessToken;
    if (token == null) throw const AppFailure('NOT_ALLOWED');
    try {
      final response = await _http
          .post(
            Uri.parse('${AppConfig.siteUrl}/api/mobile/$path'),
            headers: {'Authorization': 'Bearer $token', 'Content-Type': 'application/json'},
            body: jsonEncode(payload),
          )
          .timeout(const Duration(seconds: 30));
      Json body;
      try {
        body = asJson(jsonDecode(response.body));
      } catch (_) {
        body = {};
      }
      // The route is not on the live website yet.
      if (response.statusCode == 404 && body.isEmpty) throw const AppFailure('SITE_NOT_UPDATED');
      if (body['ok'] != true) throw AppFailure((body['code'] as String?) ?? 'GENERIC');
      return body;
    } catch (error) {
      throw AppFailure.from(error);
    }
  }
}

// ============================================================== Kalai Eco Plates (customer)

/// The store, through the same tables and functions as the website's shop.
class EcoRepository {
  EcoRepository(this.client, this.api);
  final SupabaseClient client;
  final SiteApi api;

  /// The signed-in customer's saved products (`eco_wishlist_items`, own rows by RLS).
  Future<Set<String>> wishlistIds() => _guard(() async {
        if (client.auth.currentUser == null) return <String>{};
        final rows = await client.from('eco_wishlist_items').select('product_id');
        return {for (final r in rows) r['product_id'] as String};
      });

  /// Saved products as shop cards, read the way the website's wishlist page reads them.
  Future<List<EcoProductCard>> wishlist() async {
    final ids = await wishlistIds();
    if (ids.isEmpty) return const [];
    final items = await search(sort: 'newest', limit: 60);
    return items.where((p) => ids.contains(p.id)).toList();
  }

  /// Adds or removes a product, like the website's heart button. Returns true when now saved.
  Future<bool> toggleWishlist(String productId) => _guard(() async {
        final uid = client.auth.currentUser?.id;
        if (uid == null) throw const AppFailure('SIGN_IN_REQUIRED');
        final removed = await client.from('eco_wishlist_items').delete().eq('user_id', uid).eq('product_id', productId).select('product_id');
        if (removed.isNotEmpty) return false;
        await client.from('eco_wishlist_items').insert({'product_id': productId, 'user_id': uid});
        return true;
      });

  Future<List<EcoCategory>> categories() => _guard(() async {
        final rows = await client
            .from('eco_categories')
            .select('id, parent_id, slug, name_en, image_path, sort_order')
            .order('sort_order')
            .order('name_en');
        return rows.map(EcoCategory.fromJson).toList();
      });

  /// Published products. Search, filters and sorting run in the database (`eco_search`).
  Future<List<EcoProductCard>> search({String? query, String? category, String sort = 'featured', int limit = 40, bool featured = false}) =>
      _guard(() async {
        final rows = await client.rpc('eco_search', params: {
          'p_query': (query?.trim().isEmpty ?? true) ? null : query!.trim(),
          'p_category': category,
          'p_sort': sort,
          'p_limit': limit,
          'p_offset': 0,
          'p_featured': featured,
        });
        return asJsonList(rows).map(EcoProductCard.fromJson).toList();
      });

  Future<EcoProduct?> product(String slug) => _guard(() async {
        final row = await client
            .from('eco_products')
            .select('id, slug, name_en, brand, short_description, description, material, product_type, eco_info, certifications, '
                'specifications, rating_average, rating_count, category:eco_categories!inner (name_en, is_active), '
                'variants:eco_product_variants (id, sku, name, size, pack_size, price, compare_at_price, stock, min_quantity, max_quantity, sort_order), '
                'images:eco_product_images (path, sort_order)')
            .eq('slug', slug)
            .maybeSingle();
        return row == null ? null : EcoProduct.fromJson(row);
      });

  Future<List<EcoReview>> reviews(String productId) => _guard(() async {
        final rows = await client
            .from('eco_reviews')
            .select('reviewer_name, rating, title, body, is_verified, created_at')
            .eq('product_id', productId)
            .eq('status', 'approved')
            .order('created_at', ascending: false)
            .limit(20);
        return rows.map(EcoReview.fromJson).toList();
      });

  /// The saved cart, priced by the database.
  Future<EcoQuote> cart({String? coupon, String? pincode}) => _guard(() async {
        final data = await client.rpc('eco_cart_quote', params: {
          'p_coupon': (coupon?.trim().isEmpty ?? true) ? null : coupon!.trim().toUpperCase(),
          'p_pincode': (pincode != null && RegExp(r'^[1-9][0-9]{5}$').hasMatch(pincode)) ? pincode : null,
        });
        return EcoQuote.fromJson(asJson(data));
      });

  /// Sets a pack's quantity in the saved cart; 0 removes it. The database checks stock and limits.
  Future<void> setCart(String variantId, int quantity) =>
      _guard(() => client.rpc('eco_cart_set', params: {'p_variant': variantId, 'p_quantity': quantity}));

  Future<List<EcoAddress>> addresses() => _guard(() async {
        final rows = await client.from('eco_addresses').select().order('is_default', ascending: false).order('created_at');
        return rows.map(EcoAddress.fromJson).toList();
      });

  Future<String> saveAddress(EcoAddress address) => _guard(() async {
        final row = address.id == null
            ? await client.from('eco_addresses').insert(address.toRow()).select('id').single()
            : await client.from('eco_addresses').update(address.toRow()).eq('id', address.id!).select('id').single();
        return row['id'] as String;
      });

  Future<void> deleteAddress(String id) => _guard(() => client.from('eco_addresses').delete().eq('id', id));

  Future<List<EcoOrder>> myOrders() => _guard(() async {
        final uid = client.auth.currentUser?.id;
        if (uid == null) return const [];
        final rows = await client
            .from('eco_orders')
            .select('id, number, status, payment_method, payment_status, total, created_at, items:eco_order_items (quantity)')
            .eq('customer_id', uid)
            .order('created_at', ascending: false)
            .limit(50);
        return rows.map(EcoOrder.fromJson).toList();
      });

  Future<EcoOrder?> order(String id) => _guard(() async {
        final row = await client
            .from('eco_orders')
            .select('*, items:eco_order_items (*), history:eco_order_status_history (status, note, created_at)')
            .eq('id', id)
            .maybeSingle();
        return row == null ? null : EcoOrder.fromJson(row);
      });

  /// Places the order from the saved cart. [requestId] makes a retry return the same order.
  Future<({String orderId, String number, String status})> placeOrder({
    required String requestId,
    required String addressId,
    required String method,
    String? coupon,
    String? notes,
  }) async {
    final body = await api.post('eco/place', {
      'request': requestId,
      'addressId': addressId,
      'method': method,
      'coupon': coupon,
      'notes': notes,
    });
    return (orderId: body['orderId'] as String, number: body['number'] as String, status: body['status'] as String);
  }

  Future<Json> startPayment(String orderId) async => asJson((await api.post('eco/pay-start', {'orderId': orderId}))['checkout']);

  Future<void> confirmPayment({required String orderId, required String paymentId, required String signature}) =>
      api.post('eco/pay-confirm', {'orderId': orderId, 'paymentId': paymentId, 'signature': signature});

  Future<void> reportPaymentFailure({required String orderId, required String paymentId}) =>
      api.post('eco/pay-failed', {'orderId': orderId, 'paymentId': paymentId});

  /// Returns `cancelled`, or `requested` when a paid order needs the owner to refund it.
  Future<String> cancelOrder(String id, String? reason) => _guard(() async {
        final result = await client.rpc('eco_cancel_order', params: {'p_order': id, 'p_reason': reason});
        return '$result';
      });

  Future<void> submitReview({required String productId, required int rating, String? title, required String body}) => _guard(
        () => client.rpc('eco_submit_review', params: {'p_product': productId, 'p_rating': rating, 'p_title': title, 'p_body': body}),
      );
}

// ============================================================== Kalai Eco Plates (owner)

enum EcoOrderFilter {
  needsAction('Needs action'),
  inProgress('In progress'),
  shipping('Shipping'),
  delivered('Delivered'),
  awaitingPayment('Awaiting payment'),
  cancelled('Cancelled'),
  all('All');

  const EcoOrderFilter(this.label);
  final String label;

  List<String>? get statuses => switch (this) {
        needsAction => const ['confirmed', 'cancellation_requested'],
        inProgress => const ['processing', 'packed'],
        shipping => const ['shipped', 'out_for_delivery'],
        delivered => const ['delivered'],
        awaitingPayment => const ['pending_payment', 'payment_failed'],
        cancelled => const ['cancelled', 'refund_initiated', 'refunded'],
        all => null,
      };
}

/// The owner's store tools. Each function checks `private.is_super_admin()` in the database.
class EcoOwnerRepository {
  EcoOwnerRepository(this.client);
  final SupabaseClient client;

  Future<EcoDashboard> dashboard() => _guard(() async => EcoDashboard.fromJson(asJson(await client.rpc('eco_dashboard', params: {'p_months': 6}))));

  Future<List<EcoOrder>> orders(EcoOrderFilter filter, {String? search}) => _guard(() async {
        var query = client
            .from('eco_orders')
            .select('id, number, status, payment_method, payment_status, total, created_at, shipping_address, items:eco_order_items (quantity)');
        final statuses = filter.statuses;
        if (statuses != null) query = query.inFilter('status', statuses);
        final term = search?.trim().replaceAll(RegExp(r'[^A-Za-z0-9-]'), '') ?? '';
        if (term.isNotEmpty) query = query.ilike('number', '%$term%');
        final rows = await query.order('created_at', ascending: false).limit(100);
        return rows.map(EcoOrder.fromJson).toList();
      });

  Future<EcoOrder?> order(String id) => _guard(() async {
        final row = await client
            .from('eco_orders')
            .select('*, items:eco_order_items (*), history:eco_order_status_history (status, note, created_at)')
            .eq('id', id)
            .maybeSingle();
        return row == null ? null : EcoOrder.fromJson(row);
      });

  Future<void> setStatus(String orderId, EcoOrderStatus status, {String? note}) =>
      _guard(() => client.rpc('eco_set_order_status', params: {'p_order': orderId, 'p_status': status.db, 'p_note': note}));

  Future<void> updateShipment(String orderId, {String? courier, String? trackingNumber, String? trackingUrl, DateTime? estimated}) => _guard(
        () => client.rpc('eco_update_shipment', params: {
          'p_order': orderId,
          'p_courier': courier ?? '',
          'p_tracking_number': trackingNumber ?? '',
          'p_tracking_url': trackingUrl ?? '',
          'p_estimated': estimated == null ? null : '${estimated.year.toString().padLeft(4, '0')}-${estimated.month.toString().padLeft(2, '0')}-${estimated.day.toString().padLeft(2, '0')}',
        }),
      );

  /// Every active pack with its stock, lowest first.
  Future<List<EcoStockItem>> stock() => _guard(() async {
        final rows = await client
            .from('eco_product_variants')
            .select('id, name, sku, stock, low_stock_threshold, is_active, product:eco_products!inner (name_en, status)')
            .eq('is_active', true)
            .neq('product.status', 'archived')
            .order('stock')
            .limit(300);
        return rows.map(EcoStockItem.fromRow).toList();
      });

  /// [reason]: restock, correction, damaged or return. Returns the new stock.
  Future<int> adjustStock(String variantId, int change, String reason, {String? note}) => _guard(() async {
        final value = await client.rpc('eco_adjust_stock', params: {'p_variant': variantId, 'p_change': change, 'p_reason': reason, 'p_note': note});
        return asIntOr0(value);
      });
}

// ============================================================== enquiries, quotations, construction

class EnquiryRepository {
  EnquiryRepository(this.client, this.api);
  final SupabaseClient client;
  final SiteApi api;

  static const _columns = 'id, customer_id, business_slug, kind, name, email, phone, subject, message, status, response, responded_at, '
      'quote_amount, quote_details, quote_valid_until, quote_status, created_at';

  /// The signed-in customer's own enquiries and quotation requests.
  Future<List<Enquiry>> mine() => _guard(() async {
        final uid = client.auth.currentUser?.id;
        if (uid == null) return const [];
        final rows = await client.from('customer_enquiries').select(_columns).eq('customer_id', uid).order('created_at', ascending: false).limit(50);
        return rows.map(Enquiry.fromJson).toList();
      });

  /// Every enquiry, for the owner (row rules allow only the owner to see other people's).
  Future<List<Enquiry>> all({Business? business, String? status}) => _guard(() async {
        var query = client.from('customer_enquiries').select(_columns);
        if (business != null) query = query.eq('business_slug', business.slug);
        if (status != null) query = query.eq('status', status);
        final rows = await query.order('created_at', ascending: false).limit(150);
        return rows.map(Enquiry.fromJson).toList();
      });

  Future<Enquiry?> byId(String id) => _guard(() async {
        final row = await client.from('customer_enquiries').select(_columns).eq('id', id).maybeSingle();
        return row == null ? null : Enquiry.fromJson(row);
      });

  /// Sends an enquiry or quotation request through the website, which saves and emails it.
  Future<void> send(Json payload) => api.post('enquiries', {...payload, 'submissionId': const Uuid().v4()});

  Future<void> answerQuotation(String id, {required bool accept}) =>
      _guard(() => client.rpc('answer_quotation', params: {'p_enquiry': id, 'p_accept': accept}));

  // ---- owner
  Future<void> respond(String id, {required String status, String? response}) => _guard(() async {
        final changed = await client
            .from('customer_enquiries')
            .update({'status': status, 'response': (response?.trim().isEmpty ?? true) ? null : response!.trim()})
            .eq('id', id)
            .select('id');
        if (changed.isEmpty) throw const AppFailure('NOT_ALLOWED');
      });

  Future<void> sendQuotation(String id, {required double amount, required DateTime validUntil, required String details}) => _guard(
        () => client.rpc('send_quotation', params: {
          'p_enquiry': id,
          'p_amount': amount,
          'p_valid_until': '${validUntil.year.toString().padLeft(4, '0')}-${validUntil.month.toString().padLeft(2, '0')}-${validUntil.day.toString().padLeft(2, '0')}',
          'p_details': details.trim(),
        }),
      );

  /// The owner's private note (`enquiry_notes`, which customers cannot read).
  Future<String?> note(String id) => _guard(() async {
        final row = await client.from('enquiry_notes').select('note').eq('enquiry_id', id).maybeSingle();
        return row?['note'] as String?;
      });

  Future<void> saveNote(String id, String note) => _guard(() async {
        if (note.trim().isEmpty) {
          await client.from('enquiry_notes').delete().eq('enquiry_id', id);
        } else {
          await client.from('enquiry_notes').upsert({'enquiry_id': id, 'note': note.trim()});
        }
      });

  /// Construction projects the owner chose to publish.
  Future<List<ConstructionProject>> projects() => _guard(() async {
        final rows = await client
            .from('projects')
            .select('id, title_en, description_en, category, location, status, project_images (path, created_at)')
            .eq('is_published', true)
            .order('sort_order')
            .order('created_at', ascending: false)
            .limit(30);
        return rows.map(ConstructionProject.fromJson).toList();
      });
}

// ============================================================== drivers (owner)

/// Adding drivers and giving them an app account, as on the admin site's Drivers page.
class DriverAdminRepository {
  DriverAdminRepository(this.client, this.api);
  final SupabaseClient client;
  final SiteApi api;

  /// A new driver record (`drivers`; row level security allows only the owner). Status stays
  /// at its default and changes only through `set_driver_status`, as on the admin site.
  Future<void> addDriver({required String fullName, required String phone, String? email, String? employeeCode}) => _guard(() async {
        final name = fullName.trim();
        final tel = phone.trim();
        final mail = email?.trim().toLowerCase();
        if (name.length < 2 || name.length > 80) throw const AppFailure('CHECK_FIELDS');
        if (!RegExp(r'^\+?[0-9 ().-]{7,24}$').hasMatch(tel)) throw const AppFailure('INVALID_PHONE');
        if (mail != null && mail.isNotEmpty && !RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]+$').hasMatch(mail)) throw const AppFailure('INVALID_EMAIL');
        await client.from('drivers').insert({
          'full_name': name,
          'phone': tel,
          'email': (mail == null || mail.isEmpty) ? null : mail,
          'employee_code': (employeeCode?.trim().isEmpty ?? true) ? null : employeeCode!.trim(),
        });
      });

  /// Links the driver's email to an app account (`POST /api/mobile/drivers/link`). Returns true
  /// when an invitation email was sent (no confirmed account used that email yet).
  Future<bool> linkAccount(String driverId) async {
    final body = await api.post('drivers/link', {'driverId': driverId});
    return body['invited'] == true;
  }
}

final siteApiProvider = Provider((ref) => SiteApi(ref.watch(supabaseProvider)));
final driverAdminRepositoryProvider = Provider((ref) => DriverAdminRepository(ref.watch(supabaseProvider), ref.watch(siteApiProvider)));
final ecoRepositoryProvider = Provider((ref) => EcoRepository(ref.watch(supabaseProvider), ref.watch(siteApiProvider)));
final ecoOwnerRepositoryProvider = Provider((ref) => EcoOwnerRepository(ref.watch(supabaseProvider)));
final enquiryRepositoryProvider = Provider((ref) => EnquiryRepository(ref.watch(supabaseProvider), ref.watch(siteApiProvider)));
