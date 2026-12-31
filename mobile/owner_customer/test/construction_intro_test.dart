import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:kalai_travels/features/construction/construction_intro.dart';

/// The construction page's opening film moves with the page's scrolling, as on the website, and
/// "Skip intro" scrolls straight past it.
void main() {
  Widget page(ScrollController controller) => MaterialApp(
        home: Scaffold(
          body: LayoutBuilder(
            builder: (context, box) => CustomScrollView(
              controller: controller,
              slivers: [
                SliverToBoxAdapter(child: ConstructionIntro(controller: controller, viewportHeight: box.maxHeight)),
                const SliverToBoxAdapter(child: SizedBox(height: 2000, child: Text('Page below'))),
              ],
            ),
          ),
        ),
      );

  String shownFrame(WidgetTester tester) {
    final image = tester.widgetList<Image>(find.byType(Image)).first.image as AssetImage;
    return image.assetName;
  }

  setUp(() => ConstructionIntro.shownThisLaunch = false);

  testWidgets('scrolling moves through the film', (tester) async {
    final controller = ScrollController();
    await tester.pumpWidget(page(controller));
    expect(shownFrame(tester), ConstructionIntro.frame(0));
    expect(find.text('Skip intro'), findsOneWidget);

    await tester.drag(find.byType(CustomScrollView), const Offset(0, -900));
    await tester.pump();
    expect(controller.offset, greaterThan(0));
    expect(shownFrame(tester), isNot(ConstructionIntro.frame(0)));
  });

  testWidgets('Skip intro scrolls past the film', (tester) async {
    final controller = ScrollController();
    await tester.pumpWidget(page(controller));
    final height = tester.getSize(find.byType(CustomScrollView)).height;

    await tester.tap(find.text('Skip intro'));
    await tester.pumpAndSettle();
    expect(controller.offset, closeTo(ConstructionIntro.heightFor(height), 1));
    expect(ConstructionIntro.shownThisLaunch, isTrue);
  });
}
