import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:kalai_core/kalai_core.dart';
import 'package:kalai_travels/features/common/notifications_screen.dart';
import 'package:kalai_travels/features/construction/construction_providers.dart';
import 'package:kalai_travels/features/customer/customer_providers.dart';
import 'package:kalai_travels/features/customer/customer_shell.dart';
import 'package:kalai_travels/features/eco/eco_home.dart';
import 'package:kalai_travels/features/eco/eco_providers.dart';
import 'package:kalai_travels/features/owner/owner_enquiries.dart';
import 'package:kalai_travels/features/owner/owner_providers.dart';
import 'package:kalai_travels/features/owner/owner_shell.dart';
import 'package:kalai_travels/features/owner/owner_store.dart';

/// Draws every section of both areas with no network: the kind of check that catches a screen
/// that throws while it is built (for example while its data is still loading).
void main() {
  Account account(AppRole role) => Account(profile: const Profile(id: 'u1', fullName: 'Test Person', isActive: true), role: role);

  Future<void> settle(WidgetTester tester) async {
    // Let the entrance animations and their delays finish, then remove the tree so the hero
    // slider's timer is cancelled before the test ends.
    await tester.pump(const Duration(seconds: 3));
    await tester.pumpWidget(const SizedBox());
    await tester.pump(const Duration(seconds: 1));
  }

  for (final loading in [true, false]) {
    testWidgets('the customer area draws every section (${loading ? 'while loading' : 'with no data yet'})', (tester) async {
      tester.view.physicalSize = const Size(1080, 2340);
      tester.view.devicePixelRatio = 2.75;
      addTearDown(tester.view.reset);
      final never = Completer<Never>();
      Future<T> data<T>(T value) => loading ? never.future : Future.value(value);

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            accountProvider.overrideWith((_) async => account(AppRole.customer)),
            unreadCountProvider.overrideWith((_) async => 2),
            notificationsProvider.overrideWith((_) => data(const <AppNotification>[])),
            ecoAddressesProvider.overrideWith((_) => data(const <EcoAddress>[])),
            myBookingsProvider.overrideWith((_) => data(const <Booking>[])),
            catalogProvider.overrideWith((_) => data(const <CatalogVehicle>[])),
            myEcoOrdersProvider.overrideWith((_) => data(const <EcoOrder>[])),
            myEnquiriesProvider.overrideWith((_) => data(const <Enquiry>[])),
            ecoCategoriesProvider.overrideWith((_) => data(const <EcoCategory>[])),
            ecoSearchProvider.overrideWith((_, _) => data(const <EcoProductCard>[])),
            ecoCartProvider.overrideWith((_) => data(null)),
            constructionProjectsProvider.overrideWith((_) => data(const <ConstructionProject>[])),
          ],
          child: MaterialApp(theme: KalaiTheme.light(), home: const CustomerShell()),
        ),
      );
      await tester.pump(const Duration(milliseconds: 500));
      expect(tester.takeException(), isNull);

      for (final label in ['Bookings', 'Travels', 'Eco Plates', 'Construction', 'Overview']) {
        await tester.tap(find.descendant(of: find.byType(CompactNavBar), matching: find.text(label)));
        await tester.pump(const Duration(milliseconds: 400));
        expect(tester.takeException(), isNull, reason: label);
      }

      // The website's dashboard parts are there.
      expect(find.text('Our businesses'), findsOneWidget);
      expect(find.text('Upcoming trips'), findsOneWidget);
      // The side menu, like the website's sidebar, lists all three businesses.
      await tester.tap(find.byTooltip('Menu').first);
      await tester.pump(const Duration(milliseconds: 600));
      expect(find.text('Kalai Travels'), findsWidgets);
      expect(find.text('Kalai Eco Plates'), findsWidgets);
      expect(find.text('Kalai Construction'), findsWidgets);
      expect(find.text('Sign out'), findsOneWidget);
      await settle(tester);
    });
  }

  testWidgets('the Eco Plates home draws real store rows (public catalogue copied from the live store)', (tester) async {
    tester.view.physicalSize = const Size(1080, 2340);
    tester.view.devicePixelRatio = 2.75;
    addTearDown(tester.view.reset);
    final fixture = jsonDecode(File('test/fixtures_store.json').readAsStringSync()) as Map<String, dynamic>;
    final products = [for (final p in fixture['products'] as List) EcoProductCard.fromJson(Map<String, dynamic>.from(p as Map))];
    final categories = [for (final c in fixture['categories'] as List) EcoCategory.fromJson(Map<String, dynamic>.from(c as Map))];

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          accountProvider.overrideWith((_) async => account(AppRole.customer)),
          unreadCountProvider.overrideWith((_) async => 0),
          notificationsProvider.overrideWith((_) async => const <AppNotification>[]),
          myBookingsProvider.overrideWith((_) async => const <Booking>[]),
          catalogProvider.overrideWith((_) async => const <CatalogVehicle>[]),
          myEcoOrdersProvider.overrideWith((_) async => const <EcoOrder>[]),
          myEnquiriesProvider.overrideWith((_) async => const <Enquiry>[]),
          ecoCategoriesProvider.overrideWith((_) async => categories),
          ecoSearchProvider.overrideWith((_, _) async => products),
          ecoCartProvider.overrideWith((_) async => null),
          constructionProjectsProvider.overrideWith((_) async => const <ConstructionProject>[]),
        ],
        child: MaterialApp(theme: KalaiTheme.light(), home: const Scaffold(body: EcoHomeScreen())),
      ),
    );
    await tester.pump(const Duration(seconds: 1));
    expect(tester.takeException(), isNull);
    expect(find.byWidgetPredicate((w) => w is StaggeredWords && w.text == 'Eco-friendly products for a greener tomorrow'), findsOneWidget);
    expect(find.text(categories.first.name), findsWidgets);
    await tester.drag(find.byWidgetPredicate((w) => w is StaggeredWords && w.text == 'Eco-friendly products for a greener tomorrow'), const Offset(0, -700));
    await tester.pump(const Duration(milliseconds: 500));
    expect(find.text(products.first.name, skipOffstage: false), findsWidgets);
    expect(tester.takeException(), isNull);
    await settle(tester);
  });

  testWidgets('the owner area draws every section while loading', (tester) async {
    tester.view.physicalSize = const Size(1080, 2340);
    tester.view.devicePixelRatio = 2.75;
    addTearDown(tester.view.reset);
    final never = Completer<Never>();

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          accountProvider.overrideWith((_) async => account(AppRole.superAdmin)),
          unreadCountProvider.overrideWith((_) async => 0),
          ownerDashboardProvider.overrideWith((_) => never.future),
          trackingOverviewProvider.overrideWith((_) => never.future),
          ownerBookingsProvider.overrideWith((_, _) => never.future),
          ecoDashboardProvider.overrideWith((_) => never.future),
          ownerEcoOrdersProvider.overrideWith((_, _) => never.future),
          ownerEnquiriesProvider.overrideWith((_, _) => never.future),
        ],
        child: MaterialApp(theme: KalaiTheme.light(), home: const OwnerShell()),
      ),
    );
    await tester.pump(const Duration(milliseconds: 500));
    expect(tester.takeException(), isNull);

    for (final label in ['Bookings', 'Live', 'Eco Plates', 'Enquiries', 'Overview']) {
      await tester.tap(find.descendant(of: find.byType(CompactNavBar), matching: find.text(label)));
      await tester.pump(const Duration(milliseconds: 400));
      expect(tester.takeException(), isNull, reason: label);
    }

    await tester.tap(find.byTooltip('Menu').first);
    await tester.pump(const Duration(milliseconds: 600));
    expect(find.text('Eco Plates orders'), findsWidgets);
    expect(find.text('Enquiries and quotations'), findsWidgets);
    expect(find.text('Drivers and vehicles'), findsOneWidget);
    await settle(tester);
  });
}
