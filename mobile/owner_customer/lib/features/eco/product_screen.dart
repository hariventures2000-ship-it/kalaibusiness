import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:kalai_core/kalai_core.dart';

import 'eco_providers.dart';
import 'eco_widgets.dart';

/// One product: pictures, packs, quantity and add to cart. The cart lives in the database
/// (`eco_cart_set`), so it is the same cart the website shows.
class EcoProductScreen extends ConsumerStatefulWidget {
  const EcoProductScreen({super.key, required this.slug});
  final String slug;

  @override
  ConsumerState<EcoProductScreen> createState() => _EcoProductScreenState();
}

class _EcoProductScreenState extends ConsumerState<EcoProductScreen> {
  String? _variantId;
  int _quantity = 1;
  int _image = 0;
  bool _busy = false;

  Future<void> _add(EcoVariant variant) async {
    if (ref.read(accountProvider).value == null) {
      context.push('/login');
      return;
    }
    setState(() => _busy = true);
    // Adds to what is already in the cart for this pack.
    final current = ref.read(ecoCartProvider).value?.lines.where((l) => l.variantId == variant.id).firstOrNull?.quantity ?? 0;
    final ok = await runAction(context, () => ref.read(ecoRepositoryProvider).setCart(variant.id, current + _quantity));
    if (!mounted) return;
    setState(() => _busy = false);
    if (ok) {
      ref.invalidate(ecoCartProvider);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: const Text('Added to your cart'),
          action: SnackBarAction(label: 'View cart', onPressed: () => context.push('/customer/cart')),
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final product = ref.watch(ecoProductProvider(widget.slug));
    return Scaffold(
      appBar: AppBar(
        title: const Text('Product'),
        actions: [if (product.value != null) _WishlistButton(productId: product.value!.id)],
      ),
      body: AsyncView(
        value: product,
        onRetry: () => ref.invalidate(ecoProductProvider(widget.slug)),
        data: (p) {
          if (p == null) return const EmptyState(icon: Icons.remove_shopping_cart_outlined, title: 'This product is not available');
          final variant = p.variants.where((v) => v.id == _variantId).firstOrNull ??
              p.variants.where((v) => v.available).firstOrNull ??
              p.variants.firstOrNull;
          final theme = Theme.of(context);
          final min = variant?.minQuantity ?? 1;
          if (_quantity < min) _quantity = min;
          return ListView(
            padding: const EdgeInsets.only(bottom: 120),
            children: [
              AspectRatio(
                aspectRatio: 1,
                child: p.images.isEmpty
                    ? const EcoImage(null, radius: 0)
                    : PageView.builder(
                        itemCount: p.images.length,
                        onPageChanged: (i) => setState(() => _image = i),
                        itemBuilder: (_, i) => EcoImage(p.images[i], radius: 0, fit: BoxFit.contain),
                      ),
              ),
              if (p.images.length > 1)
                Padding(
                  padding: const EdgeInsets.only(top: 8),
                  child: Row(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      for (var i = 0; i < p.images.length; i++)
                        Container(
                          width: i == _image ? 18 : 6,
                          height: 6,
                          margin: const EdgeInsets.symmetric(horizontal: 3),
                          decoration: BoxDecoration(
                            color: i == _image ? Business.ecoPlates.color : theme.dividerColor,
                            borderRadius: BorderRadius.circular(3),
                          ),
                        ),
                    ],
                  ),
                ),
              Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    if (p.categoryName != null) Text(p.categoryName!, style: theme.textTheme.labelMedium?.copyWith(color: Business.ecoPlates.color)),
                    Text(p.name, style: theme.textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.w800)),
                    if (p.ratingCount > 0)
                      Padding(
                        padding: const EdgeInsets.only(top: 4),
                        child: Row(children: [
                          const Icon(Icons.star_rounded, size: 18, color: KalaiColors.warning),
                          Text(' ${p.rating.toStringAsFixed(1)} · ${p.ratingCount} reviews'),
                        ]),
                      ),
                    const SizedBox(height: 10),
                    if (variant != null) EcoPrice(price: variant.price, was: variant.compareAtPrice, big: true),
                    if (p.shortDescription != null) ...[
                      const SizedBox(height: 10),
                      Text(p.shortDescription!, style: theme.textTheme.bodyLarge?.copyWith(height: 1.45)),
                    ],
                    if (p.variants.length > 1) ...[
                      const SectionTitle('Choose a pack'),
                      Wrap(
                        spacing: 8,
                        runSpacing: 8,
                        children: [
                          for (final v in p.variants)
                            ChoiceChip(
                              label: Text('${v.name} · ${Fmt.money(v.price)}'),
                              selected: v.id == variant?.id,
                              onSelected: v.available ? (_) => setState(() => _variantId = v.id) : null,
                            ),
                        ],
                      ),
                    ],
                    if (variant != null) ...[
                      const SizedBox(height: 16),
                      Row(
                        children: [
                          Text('Quantity', style: theme.textTheme.titleSmall),
                          const Spacer(),
                          IconButton.outlined(
                            tooltip: 'Less',
                            onPressed: _quantity > min ? () => setState(() => _quantity--) : null,
                            icon: const Icon(Icons.remove),
                          ),
                          SizedBox(width: 48, child: Text('$_quantity', textAlign: TextAlign.center, style: theme.textTheme.titleMedium)),
                          IconButton.outlined(
                            tooltip: 'More',
                            onPressed: _quantity < variant.maxOrder ? () => setState(() => _quantity++) : null,
                            icon: const Icon(Icons.add),
                          ),
                        ],
                      ),
                      Text(
                        !variant.available
                            ? 'Out of stock'
                            : [if (min > 1) 'Minimum $min', if (variant.stock <= 20) 'Only ${variant.stock} left'].join(' · '),
                        style: theme.textTheme.bodySmall?.copyWith(color: variant.available ? theme.hintColor : KalaiColors.danger),
                      ),
                    ],
                    for (final (title, value) in [
                      ('Description', p.description),
                      ('Material', p.material),
                      ('Eco information', p.ecoInfo),
                      ('Certifications', p.certifications),
                      ('Specifications', p.specifications),
                    ])
                      if (value != null && value.trim().isNotEmpty) ...[
                        SectionTitle(title),
                        Text(value, style: theme.textTheme.bodyMedium?.copyWith(height: 1.5)),
                      ],
                    _Reviews(productId: p.id),
                  ],
                ),
              ),
            ],
          );
        },
      ),
      bottomNavigationBar: product.value == null
          ? null
          : Builder(builder: (context) {
              final p = product.value!;
              final variant = p.variants.where((v) => v.id == _variantId).firstOrNull ??
                  p.variants.where((v) => v.available).firstOrNull ??
                  p.variants.firstOrNull;
              return SafeArea(
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(16, 8, 16, 12),
                  child: FilledButton.icon(
                    style: FilledButton.styleFrom(backgroundColor: Business.ecoPlates.color, minimumSize: const Size.fromHeight(52)),
                    onPressed: variant == null || !variant.available || _busy ? null : () => _add(variant),
                    icon: _busy
                        ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                        : const Icon(Icons.add_shopping_cart_rounded),
                    label: Text(variant == null || !variant.available
                        ? 'Out of stock'
                        : 'Add to cart · ${Fmt.money(variant.price * _quantity)}'),
                  ),
                ),
              );
            }),
    );
  }
}

class _Reviews extends ConsumerWidget {
  const _Reviews({required this.productId});
  final String productId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final reviews = ref.watch(ecoReviewsProvider(productId)).value ?? const <EcoReview>[];
    if (reviews.isEmpty) return const SizedBox.shrink();
    final theme = Theme.of(context);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const SectionTitle('Customer reviews'),
        for (final r in reviews)
          Card(
            child: Padding(
              padding: const EdgeInsets.all(14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(children: [
                    for (var s = 1; s <= 5; s++)
                      Icon(s <= r.rating ? Icons.star_rounded : Icons.star_outline_rounded, size: 16, color: KalaiColors.warning),
                    const SizedBox(width: 8),
                    Expanded(child: Text(r.name, style: theme.textTheme.labelLarge)),
                    if (r.verified) Pill(label: 'Verified purchase', color: Business.ecoPlates.color),
                  ]),
                  if (r.title != null) ...[const SizedBox(height: 6), Text(r.title!, style: theme.textTheme.titleSmall)],
                  const SizedBox(height: 4),
                  Text(r.body, style: theme.textTheme.bodyMedium),
                ],
              ),
            ),
          ),
      ],
    );
  }
}

/// Ids of the products the signed-in customer saved (empty when signed out).
final ecoWishlistIdsProvider = FutureProvider.autoDispose<Set<String>>((ref) => ref.watch(ecoRepositoryProvider).wishlistIds());

/// The heart button, like the website's: saves or removes the product (`eco_wishlist_items`).
class _WishlistButton extends ConsumerWidget {
  const _WishlistButton({required this.productId});
  final String productId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final saved = ref.watch(ecoWishlistIdsProvider).value?.contains(productId) ?? false;
    return IconButton(
      tooltip: saved ? 'Remove from wishlist' : 'Save to wishlist',
      icon: Icon(saved ? Icons.favorite_rounded : Icons.favorite_border_rounded, color: saved ? KalaiColors.danger : null),
      onPressed: () async {
        if (ref.read(accountProvider).value == null) {
          context.push('/login');
          return;
        }
        final ok = await runAction(
          context,
          () => ref.read(ecoRepositoryProvider).toggleWishlist(productId),
          success: saved ? 'Removed from your wishlist' : 'Saved to your wishlist',
        );
        if (ok) ref.invalidate(ecoWishlistIdsProvider);
      },
    );
  }
}
