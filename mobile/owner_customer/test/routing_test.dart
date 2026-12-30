import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:kalai_core/kalai_core.dart';
import 'package:kalai_travels/app/router.dart';
import 'package:kalai_travels/features/landing/agency_landing_screen.dart';
import 'package:kalai_travels/features/landing/landing_screen.dart';

Account _account(AppRole role) => Account(
      profile: const Profile(id: 'u1', fullName: 'Test', isActive: true),
      role: role,
    );

void main() {
  String? go(AsyncValue<Account?> account, String location, {bool recovering = false, bool ownerAttempt = false}) =>
      decideRedirect(account: account, recovering: recovering, location: location, ownerAttempt: ownerAttempt);

  test('signed-out people see the landing and sign-in pages only', () {
    const out = AsyncData<Account?>(null);
    expect(go(out, '/'), '/welcome');
    expect(go(out, '/owner'), '/welcome');
    expect(go(out, '/customer'), '/welcome');
    expect(go(out, '/welcome'), isNull);
    expect(go(out, '/login'), isNull);
    expect(go(out, '/register'), isNull);
    expect(go(out, '/owner-login'), isNull);
  });

  test('signed-out people may browse all three businesses, but not the account pages', () {
    const out = AsyncData<Account?>(null);
    expect(go(out, '/welcome/travels'), isNull);
    expect(go(out, '/shop'), isNull);
    expect(go(out, '/shop/product/areca-plates'), isNull);
    expect(go(out, '/construction'), isNull);
    expect(go(out, '/customer/cart'), '/welcome');
    expect(go(out, '/customer/quotation'), '/welcome');
    expect(go(out, '/shopping'), '/welcome');
    expect(go(out, '/construction/x'), '/welcome');
  });

  test('customers reach every business; the owner reaches store and enquiries', () {
    final customer = AsyncData<Account?>(_account(AppRole.customer));
    for (final p in ['/shop', '/shop/product/x', '/construction', '/customer/order/1', '/customer/enquiry/new', '/customer/enquiry/1']) {
      expect(go(customer, p), isNull, reason: p);
    }
    expect(go(customer, '/owner/store/order/1'), '/customer');
    expect(go(customer, '/owner/enquiry/1'), '/customer');
    final owner = AsyncData<Account?>(_account(AppRole.superAdmin));
    for (final p in ['/owner/store/order/1', '/owner/stock', '/owner/enquiry/1', '/owner/live', '/owner/fleet']) {
      expect(go(owner, p), isNull, reason: p);
    }
    expect(go(owner, '/shop'), '/owner');
  });

  test('a customer signing in on the owner screen stays there to be turned away', () {
    final customer = AsyncData<Account?>(_account(AppRole.customer));
    expect(go(customer, '/owner-login', ownerAttempt: true), isNull);
    expect(go(customer, '/customer', ownerAttempt: true), '/owner-login');
    expect(go(const AsyncLoading<Account?>(), '/owner-login', ownerAttempt: true), isNull);
    // Without an owner attempt the same customer goes to their own area, never the owner's.
    expect(go(customer, '/owner-login'), '/customer');
  });

  test('the real owner signing in on the owner screen reaches the dashboard', () {
    final owner = AsyncData<Account?>(_account(AppRole.superAdmin));
    expect(go(owner, '/owner-login', ownerAttempt: true), '/owner');
  });

  test('the owner lands in the owner area and cannot open customer pages', () {
    final owner = AsyncData<Account?>(_account(AppRole.superAdmin));
    expect(go(owner, '/login'), '/owner');
    expect(go(owner, '/customer'), '/owner');
    expect(go(owner, '/owner/booking/1'), isNull);
  });

  test('customers cannot open owner pages', () {
    final customer = AsyncData<Account?>(_account(AppRole.customer));
    expect(go(customer, '/owner'), '/customer');
    expect(go(customer, '/owner/booking/1'), '/customer');
    expect(go(customer, '/customer/booking/1'), isNull);
  });

  test('drivers and unknown roles are sent to the wrong-app page', () {
    expect(go(AsyncData<Account?>(_account(AppRole.driver)), '/customer'), '/wrong-app');
    expect(go(AsyncData<Account?>(_account(AppRole.unknown)), '/owner'), '/wrong-app');
  });

  test('loading and errors wait on the splash page', () {
    expect(go(const AsyncLoading<Account?>(), '/owner'), '/');
    expect(go(AsyncError<Account?>(const AppFailure('ACCOUNT_DISABLED'), StackTrace.empty), '/customer'), '/');
  });

  test('a password-reset link always opens the reset page', () {
    expect(go(AsyncData<Account?>(_account(AppRole.customer)), '/customer', recovering: true), '/reset-password');
  });

  testWidgets('status chips render their label', (tester) async {
    await tester.pumpWidget(const MaterialApp(home: Scaffold(body: StatusChip(BookingStatus.driverEnRoute))));
    expect(find.text('Driver on the way'), findsOneWidget);
  });

  testWidgets('the landing page renders without signing in and has the owner entry', (tester) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          companyInfoProvider.overrideWith((_) async => CompanyInfo.empty),
          travelOfferingsProvider.overrideWith((_) async => const []),
          travelReviewsProvider.overrideWith((_) async => const []),
        ],
        child: MaterialApp(theme: KalaiTheme.light(), home: const LandingScreen()),
      ),
    );
    await tester.pump(const Duration(seconds: 1));
    expect(find.text('Every journey, well looked after.'), findsOneWidget);
    expect(find.byTooltip('Owner'), findsOneWidget);
    // No reviews published: the section is left out rather than filled with samples.
    expect(find.text('What our customers say'), findsNothing);
  });

  testWidgets('the agency landing page shows all three businesses', (tester) async {
    await tester.pumpWidget(MaterialApp(theme: KalaiTheme.light(), home: const AgencyLandingScreen()));
    await tester.pump(const Duration(seconds: 1));
    expect(find.byTooltip('Owner'), findsOneWidget);
    for (final name in ['Kalai Travels', 'Kalai Eco Plates', 'Kalai Construction']) {
      await tester.scrollUntilVisible(find.text(name), 200);
      expect(find.text(name), findsOneWidget);
    }
    await tester.pump(const Duration(seconds: 2));
  });
}
