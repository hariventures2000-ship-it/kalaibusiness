import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../providers.dart';

/// Company contact details, from the same `company_settings` row the website's footer and contact
/// page read (the owner edits it in the admin site). A missing value stays null: the apps then
/// hide that line instead of inventing one.
class CompanyInfo {
  const CompanyInfo({this.phone, this.whatsapp, this.email, this.address, this.hours, this.lat, this.lng});

  final String? phone;
  final String? whatsapp;
  final String? email;
  final String? address;
  final String? hours;
  final double? lat;
  final double? lng;

  static const empty = CompanyInfo();

  bool get hasAny => phone != null || whatsapp != null || email != null || address != null;

  static String? _text(Object? value) {
    final text = value?.toString().trim();
    return text == null || text.isEmpty ? null : text;
  }

  factory CompanyInfo.fromJson(Map<String, dynamic> row) => CompanyInfo(
        phone: _text(row['phone']),
        whatsapp: _text(row['whatsapp']),
        email: _text(row['email']),
        address: _text(row['address_en']),
        hours: _text(row['business_hours_en']),
        lat: row['latitude'] == null ? null : double.tryParse('${row['latitude']}'),
        lng: row['longitude'] == null ? null : double.tryParse('${row['longitude']}'),
      );

  String? get telUri => phone == null ? null : 'tel:+${phone!.replaceAll(RegExp(r'\D'), '')}';
  String? get whatsappUri => whatsapp == null ? null : 'https://wa.me/${whatsapp!.replaceAll(RegExp(r'\D'), '')}';
  String? get mailUri => email == null ? null : 'mailto:$email';
  String? get directionsUri {
    final query = lat != null && lng != null ? '$lat,$lng' : address;
    return query == null ? null : 'https://www.google.com/maps/dir/?api=1&destination=${Uri.encodeComponent(query)}';
  }
}

/// A published customer review (`testimonials`, only rows the owner published are readable).
class Review {
  const Review({required this.name, required this.text, this.rating});
  final String name;
  final String text;
  final int? rating;

  factory Review.fromJson(Map<String, dynamic> row) => Review(
        name: '${row['customer_name'] ?? ''}'.trim(),
        text: '${row['review'] ?? ''}'.trim(),
        rating: row['rating'] is num ? (row['rating'] as num).toInt() : null,
      );
}

/// A service the owner published for Kalai Travels (`business_services`, active rows only).
class TravelOffering {
  const TravelOffering({required this.name, this.description, this.priceNote});
  final String name;
  final String? description;
  final String? priceNote;

  factory TravelOffering.fromJson(Map<String, dynamic> row) => TravelOffering(
        name: '${row['name_en'] ?? ''}'.trim(),
        description: CompanyInfo._text(row['description_en']),
        priceNote: CompanyInfo._text(row['price_note']),
      );
}

/// Read-only public content. These tables allow anonymous reads, so the landing pages work
/// before anyone signs in, exactly like the website.
class PublicContentRepository {
  PublicContentRepository(this._client);
  final SupabaseClient _client;

  static const travelSlug = 'kalai-travels';

  Future<CompanyInfo> company() async {
    final row = await _client.from('company_settings').select().maybeSingle();
    return row == null ? CompanyInfo.empty : CompanyInfo.fromJson(row);
  }

  Future<List<Review>> travelReviews() async {
    final rows = await _client
        .from('testimonials')
        .select('customer_name, review, rating')
        .eq('business_slug', travelSlug)
        .order('created_at', ascending: false)
        .limit(10);
    return rows.map(Review.fromJson).where((r) => r.name.isNotEmpty && r.text.isNotEmpty).toList();
  }

  Future<List<TravelOffering>> travelOfferings() async {
    final rows = await _client
        .from('business_services')
        .select('name_en, description_en, price_note')
        .eq('business_slug', travelSlug)
        .eq('is_active', true)
        .order('sort_order')
        .order('name_en');
    return rows.map(TravelOffering.fromJson).where((o) => o.name.isNotEmpty).toList();
  }
}

final publicContentRepositoryProvider = Provider((ref) => PublicContentRepository(ref.watch(supabaseProvider)));

/// Company details. Falls back to "nothing known" rather than failing, so landing pages always render.
final companyInfoProvider = FutureProvider<CompanyInfo>((ref) async {
  try {
    return await ref.watch(publicContentRepositoryProvider).company();
  } catch (_) {
    return CompanyInfo.empty;
  }
});

final travelReviewsProvider = FutureProvider<List<Review>>((ref) async {
  try {
    return await ref.watch(publicContentRepositoryProvider).travelReviews();
  } catch (_) {
    return const [];
  }
});

final travelOfferingsProvider = FutureProvider<List<TravelOffering>>((ref) async {
  try {
    return await ref.watch(publicContentRepositoryProvider).travelOfferings();
  } catch (_) {
    return const [];
  }
});
