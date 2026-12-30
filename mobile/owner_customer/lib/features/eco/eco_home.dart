import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:kalai_core/kalai_core.dart';

import '../common/notifications_screen.dart';
import '../common/side_menu.dart';
import 'eco_providers.dart';
import 'eco_widgets.dart';
import 'shop_screen.dart' show ProductTile;

const _forest = Color(0xFF14532D);
const _green = Color(0xFF16A34A);

/// Kalai Eco Plates home, laid out like the store's website home page: hero, shop by category,
/// featured products, new arrivals, why Kalai Eco Plates, bulk orders. Products, prices and
/// categories are read live from the store tables; the words are the website's (`eco.home`).
class EcoHomeScreen extends ConsumerWidget {
  const EcoHomeScreen({super.key});

  static const ShopQuery _featured = (query: null, category: null, sort: 'featured');
  static const ShopQuery _newest = (query: null, category: null, sort: 'newest');

  static const _why = [
    (Icons.eco_rounded, 'Eco-friendly', 'Made from fallen areca leaves, paper and wood. Compostable and plastic-free.'),
    (Icons.verified_rounded, 'Strong and safe', 'Sturdy enough for hot and wet food, free from chemicals and coatings.'),
    (Icons.savings_rounded, 'Fair prices', 'Pack sizes for homes and businesses, with better prices in bulk.'),
    (Icons.local_shipping_rounded, 'Reliable delivery', 'Packed with care and delivered with tracking details.'),
    (Icons.inventory_2_rounded, 'Thoughtful packaging', 'We pack with recycled material wherever we can.'),
  ];

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final theme = Theme.of(context);
    final signedIn = ref.watch(accountProvider).value != null;
    final categories = ref.watch(ecoCategoriesProvider);
    final featured = ref.watch(ecoSearchProvider(_featured));
    final newest = ref.watch(ecoSearchProvider(_newest));
    final cart = signedIn ? ref.watch(ecoCartProvider).value : null;
    final orders = signedIn ? (ref.watch(myEcoOrdersProvider).value ?? const <EcoOrder>[]) : const <EcoOrder>[];
    final openOrder = orders.where((o) => !o.status.isClosed).firstOrNull;

    void need(String route) => context.push(signedIn ? route : '/login');

    return RefreshIndicator(
      color: _green,
      onRefresh: () async {
        ref.invalidate(ecoCategoriesProvider);
        ref.invalidate(ecoSearchProvider(_featured));
        ref.invalidate(ecoSearchProvider(_newest));
        ref.invalidate(ecoCartProvider);
        ref.invalidate(myEcoOrdersProvider);
        await ref.read(ecoSearchProvider(_featured).future);
      },
      child: CustomScrollView(
        slivers: [
          SliverToBoxAdapter(child: _Hero(cartCount: cart?.itemCount ?? 0, onCart: () => need('/customer/cart'))),
          SliverPadding(
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
            sliver: SliverList.list(
              children: [
                Row(
                  children: [
                    _Quick(icon: Icons.storefront_rounded, label: 'Shop all', onTap: () => context.push('/shop')),
                    _Quick(icon: Icons.inventory_2_outlined, label: 'My orders', onTap: () => need('/customer/orders')),
                    _Quick(icon: Icons.location_on_outlined, label: 'Addresses', onTap: () => need('/customer/addresses')),
                    _Quick(icon: Icons.request_quote_outlined, label: 'Bulk enquiry', onTap: () => need('/customer/enquiry/new?business=kalai-eco-plates')),
                  ],
                ),
                if (openOrder != null)
                  Card(
                    margin: const EdgeInsets.only(top: 14),
                    child: ListTile(
                      leading: const Icon(Icons.local_shipping_outlined, color: _green),
                      title: Text('Order ${openOrder.number}'),
                      subtitle: Text('${Fmt.money(openOrder.total)} · ${openOrder.status.label}'),
                      trailing: EcoStatusChip(openOrder.status),
                      onTap: () => context.push('/customer/order/${openOrder.id}'),
                    ),
                  ),
                _Heading(eyebrow: 'Shop by category', title: 'Find what you need', action: 'View all', onAction: () => context.push('/shop')),
                SizedBox(
                  height: 170,
                  child: categories.when(
                    loading: () => const Center(child: CircularProgressIndicator()),
                    error: (e, _) => ErrorRetry(failure: AppFailure.from(e), onRetry: () => ref.invalidate(ecoCategoriesProvider)),
                    data: (list) {
                      final top = list.where((c) => c.parentId == null).toList();
                      return ListView.separated(
                        scrollDirection: Axis.horizontal,
                        itemCount: top.length,
                        separatorBuilder: (_, _) => const SizedBox(width: 10),
                        itemBuilder: (_, i) => Reveal(
                          delay: Duration(milliseconds: 60 * i),
                          child: _CategoryTile(category: top[i], onTap: () => context.push('/shop?category=${top[i].slug}')),
                        ),
                      );
                    },
                  ),
                ),
                _Heading(eyebrow: 'Handpicked', title: 'Featured products', action: 'Shop all products', onAction: () => context.push('/shop')),
                _ProductRow(value: featured, onRetry: () => ref.invalidate(ecoSearchProvider(_featured))),
                _Heading(eyebrow: 'Just in', title: 'New arrivals', action: 'View all', onAction: () => context.push('/shop')),
                _ProductRow(value: newest, onRetry: () => ref.invalidate(ecoSearchProvider(_newest))),
                const _Heading(eyebrow: 'Why Kalai Eco Plates', title: 'Good for your table and the planet'),
                Text('Every product breaks down naturally, so your celebrations leave no plastic behind.', style: theme.textTheme.bodyMedium?.copyWith(height: 1.45)),
                const SizedBox(height: 10),
                for (final (i, (icon, title, text)) in _why.indexed)
                  Reveal(
                    delay: Duration(milliseconds: 70 * i),
                    child: Card(
                      child: ListTile(
                        leading: CircleAvatar(backgroundColor: _green.withValues(alpha: 0.12), child: Icon(icon, color: _green)),
                        title: Text(title, style: const TextStyle(fontWeight: FontWeight.w700)),
                        subtitle: Text(text),
                      ),
                    ),
                  ),
                const SizedBox(height: 14),
                Card(
                  color: _forest,
                  child: Padding(
                    padding: const EdgeInsets.all(18),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text('BULK AND WHOLESALE', style: theme.textTheme.labelMedium?.copyWith(color: Colors.white70, letterSpacing: 1.2, fontWeight: FontWeight.w800)),
                        const SizedBox(height: 6),
                        Text('Ordering for a business or event?', style: theme.textTheme.titleLarge?.copyWith(color: Colors.white, fontWeight: FontWeight.w800)),
                        const SizedBox(height: 6),
                        Text(
                          'Tell us what you need and how many. We will send a quotation with bulk pricing and delivery dates.',
                          style: theme.textTheme.bodyMedium?.copyWith(color: Colors.white.withValues(alpha: 0.85), height: 1.45),
                        ),
                        const SizedBox(height: 10),
                        Wrap(
                          spacing: 6,
                          runSpacing: 6,
                          children: [
                            for (final t in ['Hotels', 'Restaurants', 'Caterers', 'Weddings and events', 'Retailers', 'Wholesale buyers'])
                              Chip(label: Text(t, style: const TextStyle(fontSize: 12)), visualDensity: VisualDensity.compact),
                          ],
                        ),
                        const SizedBox(height: 12),
                        FilledButton(
                          style: FilledButton.styleFrom(backgroundColor: Colors.white, foregroundColor: _forest),
                          onPressed: () => need('/customer/enquiry/new?business=kalai-eco-plates'),
                          child: const Text('Bulk enquiry'),
                        ),
                      ],
                    ),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _Hero extends StatelessWidget {
  const _Hero({required this.cartCount, required this.onCart});
  final int cartCount;
  final VoidCallback onCart;

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    final top = MediaQuery.paddingOf(context).top;
    return SizedBox(
      height: 430 + top,
      child: Stack(
        fit: StackFit.expand,
        children: [
          Image.asset('assets/images/eco-plate-table.jpg', fit: BoxFit.cover, semanticLabel: 'Areca leaf plates on a table'),
          const DecoratedBox(
            decoration: BoxDecoration(
              gradient: LinearGradient(
                begin: Alignment.topCenter,
                end: Alignment.bottomCenter,
                colors: [Color(0x9914532D), Color(0x4414532D), Color(0xF014532D)],
              ),
            ),
          ),
          const _FallingLeaves(),
          Positioned(
            top: top + 4,
            left: 4,
            right: 4,
            child: Row(
              children: [
                menuButton(context, color: Colors.white) ??
                    IconButton(tooltip: 'Back', onPressed: () => Navigator.of(context).maybePop(), icon: const Icon(Icons.arrow_back_rounded, color: Colors.white)),
                const SizedBox(width: 6),
                const Icon(Icons.eco_rounded, color: Color(0xFF86EFAC)),
                const SizedBox(width: 6),
                Expanded(
                  child: Text('Kalai Eco Plates',
                      maxLines: 1, overflow: TextOverflow.ellipsis, style: text.titleMedium?.copyWith(color: Colors.white, fontWeight: FontWeight.w800)),
                ),
                IconButton(
                  tooltip: 'Cart',
                  onPressed: onCart,
                  icon: Badge(isLabelVisible: cartCount > 0, label: Text('$cartCount'), child: const Icon(Icons.shopping_cart_outlined, color: Colors.white)),
                ),
                const NotificationBell(color: Colors.white),
              ],
            ),
          ),
          Positioned(
            left: 20,
            right: 20,
            bottom: 26,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Reveal(
                  delay: const Duration(milliseconds: 80),
                  child: const Pill(label: 'Natural. Compostable. Affordable.', color: Color(0xFF86EFAC)),
                ),
                const SizedBox(height: 12),
                Reveal(
                  delay: const Duration(milliseconds: 200),
                  child: StaggeredWords('Eco-friendly products for a greener tomorrow',
                      step: const Duration(milliseconds: 110),
                      style: text.headlineMedium?.copyWith(color: Colors.white, fontWeight: FontWeight.w800, height: 1.1)),
                ),
                const SizedBox(height: 8),
                Reveal(
                  delay: const Duration(milliseconds: 320),
                  child: Text(
                    'Areca leaf plates, paper cups and biodegradable packaging for homes, events, hotels and caterers.',
                    style: text.bodyMedium?.copyWith(color: Colors.white.withValues(alpha: 0.88), height: 1.45),
                  ),
                ),
                const SizedBox(height: 16),
                Reveal(
                  delay: const Duration(milliseconds: 440),
                  child: Row(children: [
                    Expanded(
                      child: FilledButton.icon(
                        style: FilledButton.styleFrom(backgroundColor: Colors.white, foregroundColor: _forest),
                        onPressed: () => context.push('/shop'),
                        icon: const Icon(Icons.arrow_forward_rounded),
                        label: const Text('Shop now'),
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: OutlinedButton(
                        style: OutlinedButton.styleFrom(foregroundColor: Colors.white, side: const BorderSide(color: Colors.white54)),
                        onPressed: () => context.push('/shop'),
                        child: const Text('Categories'),
                      ),
                    ),
                  ]),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// A few leaves drifting down the hero, like the website's animated store banner.
class _FallingLeaves extends StatefulWidget {
  const _FallingLeaves();

  @override
  State<_FallingLeaves> createState() => _FallingLeavesState();
}

class _FallingLeavesState extends State<_FallingLeaves> with SingleTickerProviderStateMixin {
  late final _controller = AnimationController(vsync: this, duration: const Duration(seconds: 14))..repeat();
  static const _leaves = [(0.12, 0.0, 22.0), (0.42, 0.35, 16.0), (0.7, 0.6, 26.0), (0.88, 0.15, 18.0), (0.28, 0.8, 14.0)];

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (MediaQuery.disableAnimationsOf(context)) return const SizedBox.shrink();
    return IgnorePointer(
      child: AnimatedBuilder(
        animation: _controller,
        builder: (context, _) => LayoutBuilder(
          builder: (context, box) => Stack(
            children: [
              for (final (x, offset, size) in _leaves)
                Builder(builder: (_) {
                  final t = (_controller.value + offset) % 1.0;
                  return Positioned(
                    left: box.maxWidth * x + math.sin(t * math.pi * 4) * 18,
                    top: box.maxHeight * (t * 1.1 - 0.1),
                    child: Transform.rotate(
                      angle: t * math.pi * 2,
                      child: Icon(Icons.eco_rounded, size: size, color: const Color(0xFF86EFAC).withValues(alpha: 0.35 * (1 - t) + 0.1)),
                    ),
                  );
                }),
            ],
          ),
        ),
      ),
    );
  }
}

class _Quick extends StatelessWidget {
  const _Quick({required this.icon, required this.label, required this.onTap});
  final IconData icon;
  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Expanded(
      child: InkWell(
        borderRadius: BorderRadius.circular(16),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 8),
          child: Column(children: [
            CircleAvatar(radius: 24, backgroundColor: _green.withValues(alpha: 0.12), child: Icon(icon, color: _green)),
            const SizedBox(height: 6),
            Text(label, textAlign: TextAlign.center, style: Theme.of(context).textTheme.labelMedium),
          ]),
        ),
      ),
    );
  }
}

class _Heading extends StatelessWidget {
  const _Heading({required this.eyebrow, required this.title, this.action, this.onAction});
  final String eyebrow;
  final String title;
  final String? action;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context).textTheme;
    return Padding(
      padding: const EdgeInsets.only(top: 26, bottom: 10),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.end,
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(eyebrow.toUpperCase(), style: theme.labelMedium?.copyWith(color: _green, letterSpacing: 1.2, fontWeight: FontWeight.w800)),
                const SizedBox(height: 2),
                Text(title, style: theme.titleLarge?.copyWith(fontWeight: FontWeight.w800)),
              ],
            ),
          ),
          if (action != null) TextButton(onPressed: onAction, child: Text(action!)),
        ],
      ),
    );
  }
}

class _CategoryTile extends StatelessWidget {
  const _CategoryTile({required this.category, required this.onTap});
  final EcoCategory category;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: 136,
      child: Material(
        borderRadius: BorderRadius.circular(20),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          child: Stack(
            fit: StackFit.expand,
            children: [
              category.imagePath == null
                  ? Image.asset('assets/images/eco-areca-palm.jpg', fit: BoxFit.cover)
                  : EcoImage(category.imagePath, radius: 0),
              const DecoratedBox(
                decoration: BoxDecoration(
                  gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [Colors.transparent, Color(0xDD14532D)]),
                ),
              ),
              Positioned(
                left: 10,
                right: 10,
                bottom: 10,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(category.name, maxLines: 2, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800)),
                    const Text('Shop now →', style: TextStyle(color: Colors.white70, fontSize: 12)),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _ProductRow extends StatelessWidget {
  const _ProductRow({required this.value, required this.onRetry});
  final AsyncValue<List<EcoProductCard>> value;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      height: 290,
      child: value.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (e, _) => ErrorRetry(failure: AppFailure.from(e), onRetry: onRetry),
        data: (items) => items.isEmpty
            ? const EmptyState(icon: Icons.inventory_2_outlined, title: 'Our products are on their way')
            : ListView.separated(
                scrollDirection: Axis.horizontal,
                itemCount: math.min(items.length, 10),
                separatorBuilder: (_, _) => const SizedBox(width: 12),
                itemBuilder: (_, i) => SizedBox(width: 170, child: ProductTile(product: items[i])),
              ),
      ),
    );
  }
}
