import 'package:kalai_core/kalai_core.dart';

/// Shop filters chosen on the shop screen.
typedef ShopQuery = ({String? query, String? category, String sort});

final ecoCategoriesProvider = FutureProvider.autoDispose<List<EcoCategory>>((ref) {
  ref.keepAlive();
  return ref.watch(ecoRepositoryProvider).categories();
});

final ecoSearchProvider = FutureProvider.autoDispose.family<List<EcoProductCard>, ShopQuery>(
  (ref, q) => ref.watch(ecoRepositoryProvider).search(query: q.query, category: q.category, sort: q.sort),
);

final ecoProductProvider = FutureProvider.autoDispose.family<EcoProduct?, String>((ref, slug) => ref.watch(ecoRepositoryProvider).product(slug));

final ecoReviewsProvider = FutureProvider.autoDispose.family<List<EcoReview>, String>((ref, id) => ref.watch(ecoRepositoryProvider).reviews(id));

/// The signed-in customer's saved cart, priced by the database. Empty when signed out.
final ecoCartProvider = FutureProvider.autoDispose<EcoQuote?>((ref) async {
  final account = await ref.watch(accountProvider.future);
  if (account == null) return null;
  return ref.watch(ecoRepositoryProvider).cart();
});

final ecoAddressesProvider = FutureProvider.autoDispose<List<EcoAddress>>((ref) => ref.watch(ecoRepositoryProvider).addresses());

final myEcoOrdersProvider = FutureProvider.autoDispose<List<EcoOrder>>((ref) {
  refreshEvery(ref, const Duration(seconds: 60));
  return ref.watch(ecoRepositoryProvider).myOrders();
});

final ecoOrderProvider = FutureProvider.autoDispose.family<EcoOrder?, String>((ref, id) {
  refreshEvery(ref, const Duration(seconds: 30));
  return ref.watch(ecoRepositoryProvider).order(id);
});
