import 'package:kalai_core/kalai_core.dart';

final constructionProjectsProvider = FutureProvider.autoDispose<List<ConstructionProject>>((ref) async {
  ref.keepAlive();
  try {
    return await ref.watch(enquiryRepositoryProvider).projects();
  } catch (_) {
    return const [];
  }
});

/// The customer's own enquiries and quotation requests, for every business.
final myEnquiriesProvider = FutureProvider.autoDispose<List<Enquiry>>((ref) {
  refreshEvery(ref, const Duration(seconds: 60));
  return ref.watch(enquiryRepositoryProvider).mine();
});

final enquiryProvider = FutureProvider.autoDispose.family<Enquiry?, String>((ref, id) => ref.watch(enquiryRepositoryProvider).byId(id));
