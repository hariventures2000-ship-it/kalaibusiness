import 'package:flutter/material.dart';
import 'package:kalai_core/kalai_core.dart';

/// A picture from the website's media storage, with a calm placeholder.
class EcoImage extends StatelessWidget {
  const EcoImage(this.path, {super.key, this.fit = BoxFit.cover, this.radius = 16});
  final String? path;
  final BoxFit fit;
  final double radius;

  @override
  Widget build(BuildContext context) {
    final placeholder = Container(
      color: Business.ecoPlates.color.withValues(alpha: 0.08),
      alignment: Alignment.center,
      child: Icon(Icons.eco_outlined, color: Business.ecoPlates.color.withValues(alpha: 0.6)),
    );
    return ClipRRect(
      borderRadius: BorderRadius.circular(radius),
      child: path == null
          ? placeholder
          : Image.network(
              AppConfig.mediaUrl(path!),
              fit: fit,
              errorBuilder: (_, _, _) => placeholder,
              loadingBuilder: (context, child, progress) => progress == null ? child : placeholder,
            ),
    );
  }
}

/// Price with the struck-through "was" price when on sale.
class EcoPrice extends StatelessWidget {
  const EcoPrice({super.key, required this.price, this.was, this.big = false});
  final double price;
  final double? was;
  final bool big;

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    return Wrap(
      crossAxisAlignment: WrapCrossAlignment.end,
      spacing: 6,
      children: [
        Text(Fmt.money(price), style: (big ? text.headlineSmall : text.titleMedium)?.copyWith(fontWeight: FontWeight.w800)),
        if (was != null && was! > price)
          Text(Fmt.money(was), style: text.bodySmall?.copyWith(decoration: TextDecoration.lineThrough, color: Theme.of(context).hintColor)),
      ],
    );
  }
}

class EcoStatusChip extends StatelessWidget {
  const EcoStatusChip(this.status, {super.key});
  final EcoOrderStatus status;

  @override
  Widget build(BuildContext context) => Pill(label: status.label, color: status.color);
}
