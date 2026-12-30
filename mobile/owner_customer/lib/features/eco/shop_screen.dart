import 'dart:async';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:kalai_core/kalai_core.dart';

import 'eco_providers.dart';
import 'eco_widgets.dart';

/// Kalai Eco Plates shop: the same published products, categories and prices as the website's store.
/// Open to everyone; adding to the cart asks people to sign in.
class EcoShopScreen extends ConsumerStatefulWidget {
  const EcoShopScreen({super.key, this.showBack = false, this.initialCategory});

  /// A category slug to open with, e.g. from the Eco Plates home page.
  final String? initialCategory;

  /// True when opened as its own page (from the landing page) rather than as a tab.
  final bool showBack;

  @override
  ConsumerState<EcoShopScreen> createState() => _EcoShopScreenState();
}

class _EcoShopScreenState extends ConsumerState<EcoShopScreen> {
  final _search = TextEditingController();
  Timer? _debounce;
  String? _query;
  late String? _category = widget.initialCategory;
  String _sort = 'featured';

  static const _sorts = {
    'featured': 'Featured',
    'best_selling': 'Best selling',
    'newest': 'Newest',
    'price_asc': 'Price: low to high',
    'price_desc': 'Price: high to low',
    'rating': 'Top rated',
  };

  @override
  void dispose() {
    _debounce?.cancel();
    _search.dispose();
    super.dispose();
  }

  ShopQuery get _q => (query: _query, category: _category, sort: _sort);

  @override
  Widget build(BuildContext context) {
    final products = ref.watch(ecoSearchProvider(_q));
    final categories = ref.watch(ecoCategoriesProvider).value ?? const <EcoCategory>[];
    final signedIn = ref.watch(accountProvider).value != null;
    final cartCount = signedIn ? (ref.watch(ecoCartProvider).value?.itemCount ?? 0) : 0;

    return Scaffold(
      appBar: AppBar(
        automaticallyImplyLeading: widget.showBack,
        title: const Row(children: [Icon(Icons.eco_rounded, color: Color(0xFF16A34A)), SizedBox(width: 8), Text('Kalai Eco Plates')]),
        actions: [
          if (signedIn)
            IconButton(tooltip: 'My orders', onPressed: () => context.push('/customer/orders'), icon: const Icon(Icons.inventory_2_outlined)),
          IconButton(
            tooltip: 'Cart',
            onPressed: () => context.push(signedIn ? '/customer/cart' : '/login'),
            icon: Badge(isLabelVisible: cartCount > 0, label: Text('$cartCount'), child: const Icon(Icons.shopping_bag_outlined)),
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: () async {
          ref.invalidate(ecoSearchProvider(_q));
          ref.invalidate(ecoCategoriesProvider);
          await ref.read(ecoSearchProvider(_q).future);
        },
        child: CustomScrollView(
          slivers: [
            SliverToBoxAdapter(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(16, 4, 16, 8),
                child: TextField(
                  controller: _search,
                  textInputAction: TextInputAction.search,
                  decoration: InputDecoration(
                    hintText: 'Search plates, bowls, sizes…',
                    prefixIcon: const Icon(Icons.search),
                    suffixIcon: _search.text.isEmpty
                        ? null
                        : IconButton(
                            tooltip: 'Clear',
                            icon: const Icon(Icons.close),
                            onPressed: () => setState(() {
                              _search.clear();
                              _query = null;
                            }),
                          ),
                  ),
                  onChanged: (v) {
                    _debounce?.cancel();
                    _debounce = Timer(const Duration(milliseconds: 400), () => setState(() => _query = v.trim().isEmpty ? null : v.trim()));
                  },
                ),
              ),
            ),
            SliverToBoxAdapter(
              child: SizedBox(
                height: 44,
                child: ListView(
                  scrollDirection: Axis.horizontal,
                  padding: const EdgeInsets.symmetric(horizontal: 16),
                  children: [
                    Padding(
                      padding: const EdgeInsets.only(right: 8),
                      child: ChoiceChip(label: const Text('All'), selected: _category == null, onSelected: (_) => setState(() => _category = null)),
                    ),
                    for (final c in categories.where((c) => c.parentId == null))
                      Padding(
                        padding: const EdgeInsets.only(right: 8),
                        child: ChoiceChip(label: Text(c.name), selected: _category == c.slug, onSelected: (_) => setState(() => _category = c.slug)),
                      ),
                  ],
                ),
              ),
            ),
            SliverToBoxAdapter(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(16, 4, 8, 0),
                child: Row(
                  children: [
                    Expanded(
                      child: Text(
                        products.value == null ? '' : '${products.value!.length} products',
                        style: Theme.of(context).textTheme.bodySmall,
                      ),
                    ),
                    PopupMenuButton<String>(
                      tooltip: 'Sort',
                      initialValue: _sort,
                      onSelected: (v) => setState(() => _sort = v),
                      itemBuilder: (_) => [for (final e in _sorts.entries) PopupMenuItem(value: e.key, child: Text(e.value))],
                      child: Padding(
                        padding: const EdgeInsets.all(8),
                        child: Row(children: [const Icon(Icons.sort_rounded, size: 18), const SizedBox(width: 4), Text(_sorts[_sort]!)]),
                      ),
                    ),
                  ],
                ),
              ),
            ),
            products.when(
              loading: () => const SliverToBoxAdapter(child: SizedBox(height: 400, child: SkeletonList(count: 4, itemHeight: 110))),
              error: (e, _) => SliverToBoxAdapter(child: ErrorRetry(failure: AppFailure.from(e), onRetry: () => ref.invalidate(ecoSearchProvider(_q)))),
              data: (items) => items.isEmpty
                  ? const SliverToBoxAdapter(
                      child: EmptyState(icon: Icons.search_off_rounded, title: 'No products found', message: 'Try another search or category.'),
                    )
                  : SliverPadding(
                      padding: const EdgeInsets.fromLTRB(16, 4, 16, 32),
                      sliver: SliverGrid.builder(
                        gridDelegate: const SliverGridDelegateWithMaxCrossAxisExtent(
                          maxCrossAxisExtent: 240,
                          mainAxisSpacing: 12,
                          crossAxisSpacing: 12,
                          childAspectRatio: 0.62,
                        ),
                        itemCount: items.length,
                        itemBuilder: (_, i) => ProductTile(product: items[i]),
                      ),
                    ),
            ),
          ],
        ),
      ),
    );
  }
}

class ProductTile extends StatelessWidget {
  const ProductTile({super.key, required this.product});
  final EcoProductCard product;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Card(
      margin: EdgeInsets.zero,
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: () => context.push('/shop/product/${product.slug}'),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            AspectRatio(
              aspectRatio: 1,
              child: Stack(
                fit: StackFit.expand,
                children: [
                  EcoImage(product.imagePath, radius: 0),
                  if (product.onSale || product.isBestSeller || !product.inStock)
                    Positioned(
                      left: 8,
                      top: 8,
                      child: Pill(
                        label: !product.inStock ? 'Out of stock' : (product.onSale ? 'Sale' : 'Best seller'),
                        color: !product.inStock ? Colors.grey : (product.onSale ? KalaiColors.danger : Business.ecoPlates.color),
                      ),
                    ),
                ],
              ),
            ),
            Expanded(
              child: Padding(
                padding: const EdgeInsets.all(10),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    if (product.categoryName != null)
                      Text(product.categoryName!, maxLines: 1, overflow: TextOverflow.ellipsis, style: theme.textTheme.labelSmall?.copyWith(color: theme.hintColor)),
                    Text(product.name, maxLines: 2, overflow: TextOverflow.ellipsis, style: theme.textTheme.titleSmall?.copyWith(fontWeight: FontWeight.w700)),
                    const Spacer(),
                    if (product.ratingCount > 0)
                      Row(children: [
                        const Icon(Icons.star_rounded, size: 14, color: KalaiColors.warning),
                        Text(' ${product.rating.toStringAsFixed(1)} (${product.ratingCount})', style: theme.textTheme.labelSmall),
                      ]),
                    Row(
                      children: [
                        if (product.variantCount > 1) Text('From ', style: theme.textTheme.labelSmall),
                        Expanded(child: EcoPrice(price: product.price, was: product.compareAtPrice)),
                      ],
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
