import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:kalai_core/kalai_core.dart';

import '../features/auth/auth_screens.dart';
import '../features/auth/owner_login_screen.dart';
import '../features/auth/splash_screen.dart';
import '../features/common/notifications_screen.dart';
import '../features/construction/construction_screen.dart';
import '../features/construction/enquiry_screens.dart';
import '../features/customer/booking_detail_screen.dart';
import '../features/customer/booking_form_screen.dart';
import '../features/customer/customer_shell.dart';
import '../features/customer/my_bookings_screen.dart';
import '../features/customer/profile_screen.dart';
import '../features/customer/tracking_screen.dart';
import '../features/eco/cart_checkout.dart';
import '../features/eco/eco_home.dart';
import '../features/eco/eco_workspace.dart';
import '../features/eco/orders_screens.dart';
import '../features/eco/product_screen.dart';
import '../features/eco/shop_screen.dart';
import '../features/landing/agency_landing_screen.dart';
import '../features/landing/landing_screen.dart';
import '../features/owner/owner_booking_screen.dart';
import '../features/owner/owner_enquiries.dart';
import '../features/owner/owner_more.dart';
import '../features/owner/owner_shell.dart';
import '../features/owner/owner_store.dart';

/// Where a person may be, from their verified role. Pure, so it can be unit tested.
///
/// - signed out: the landing pages, the sign-in pages, the Eco Plates shop and the Construction page
/// - SUPER_ADMIN: the owner area
/// - CUSTOMER: the customer area
/// - DRIVER (or anything else): told to use the driver app
///
/// [ownerAttempt] is true while someone signs in from the owner screen: they stay there until
/// the database's answer about their role is in, so a customer is turned away on that screen.
String? decideRedirect({
  required AsyncValue<Account?> account,
  required bool recovering,
  required String location,
  bool ownerAttempt = false,
}) {
  const signInPages = {'/login', '/register', '/forgot-password', '/owner-login'};
  bool under(String root) => location == root || location.startsWith('$root/');
  // Pages anyone may browse, as on the website: the landing pages, the shop and Construction.
  final browsing = under('/welcome') || under('/shop') || location == '/construction';
  if (recovering) return location == '/reset-password' ? null : '/reset-password';
  if (ownerAttempt && account.value?.role != AppRole.superAdmin) return location == '/owner-login' ? null : '/owner-login';
  if (account.isLoading && !account.hasValue) return location == '/' ? null : '/';
  if (account.hasError) return location == '/' ? null : '/';

  final current = account.value;
  if (current == null) return (browsing || signInPages.contains(location)) ? null : '/welcome';

  final home = switch (current.role) {
    AppRole.superAdmin => '/owner',
    AppRole.customer => '/customer',
    _ => '/wrong-app',
  };
  final allowed = switch (current.role) {
    AppRole.superAdmin => under('/owner') || location == '/notifications',
    AppRole.customer => under('/customer') || under('/shop') || location == '/construction' || location == '/notifications',
    _ => location == '/wrong-app',
  };
  return allowed ? null : home;
}

final routerProvider = Provider<GoRouter>((ref) {
  final refresh = ValueNotifier<int>(0);
  ref.listen(accountProvider, (_, _) => refresh.value++);
  ref.listen(passwordRecoveryProvider, (_, _) => refresh.value++);
  ref.listen(ownerAttemptProvider, (_, _) => refresh.value++);
  ref.onDispose(refresh.dispose);

  return GoRouter(
    initialLocation: '/',
    refreshListenable: refresh,
    redirect: (context, state) => decideRedirect(
      account: ref.read(accountProvider),
      recovering: ref.read(passwordRecoveryProvider),
      location: state.matchedLocation,
      ownerAttempt: ref.read(ownerAttemptProvider),
    ),
    routes: [
      GoRoute(path: '/', builder: (_, _) => const SplashScreen()),
      GoRoute(
        path: '/welcome',
        builder: (_, _) => const AgencyLandingScreen(),
        routes: [GoRoute(path: 'travels', builder: (_, _) => const LandingScreen())],
      ),
      GoRoute(
        path: '/shop',
        builder: (_, state) => EcoShopScreen(showBack: true, initialCategory: state.uri.queryParameters['category']),
        routes: [
          GoRoute(path: 'home', builder: (_, _) => const Scaffold(body: EcoHomeScreen())),
          GoRoute(path: 'product/:slug', builder: (_, state) => EcoProductScreen(slug: state.pathParameters['slug']!)),
        ],
      ),
      GoRoute(path: '/construction', builder: (_, _) => const ConstructionScreen()),
      GoRoute(path: '/login', builder: (_, _) => const LoginScreen()),
      GoRoute(path: '/owner-login', builder: (_, _) => const OwnerLoginScreen()),
      GoRoute(path: '/register', builder: (_, _) => const RegisterScreen()),
      GoRoute(path: '/forgot-password', builder: (_, _) => const ForgotPasswordScreen()),
      GoRoute(path: '/reset-password', builder: (_, _) => const ResetPasswordScreen()),
      GoRoute(path: '/wrong-app', builder: (_, _) => const WrongAppScreen()),
      GoRoute(path: '/notifications', builder: (_, _) => const NotificationsScreen()),
      GoRoute(
        path: '/customer',
        builder: (_, _) => const CustomerShell(),
        routes: [
          GoRoute(
            path: 'book',
            builder: (_, state) => BookingFormScreen(vehicleId: state.uri.queryParameters['vehicle']),
          ),
          GoRoute(
            path: 'booking/:id',
            builder: (_, state) => BookingDetailScreen(
              bookingId: state.pathParameters['id']!,
              autoPay: state.uri.queryParameters['pay'] == '1',
            ),
            routes: [
              GoRoute(path: 'track', builder: (_, state) => TrackingScreen(bookingId: state.pathParameters['id']!)),
            ],
          ),
          GoRoute(path: 'profile', builder: (_, _) => const ProfileScreen()),
          GoRoute(
            path: 'bookings',
            builder: (_, state) => MyBookingsScreen(standalone: true, initialFilter: BookingFilter.parse(state.uri.queryParameters['filter'])),
          ),
          GoRoute(path: 'wishlist', builder: (_, _) => const EcoWishlistScreen()),
          GoRoute(path: 'settings', builder: (_, _) => const CustomerSettingsScreen()),
          GoRoute(path: 'help', builder: (_, _) => const HelpScreen()),
          // Kalai Eco Plates
          GoRoute(path: 'cart', builder: (_, _) => const EcoCartScreen()),
          GoRoute(path: 'checkout', builder: (_, _) => const EcoCheckoutScreen()),
          GoRoute(path: 'orders', builder: (_, _) => const EcoOrdersScreen()),
          GoRoute(path: 'order/:id', builder: (_, state) => EcoOrderScreen(orderId: state.pathParameters['id']!)),
          GoRoute(path: 'addresses', builder: (_, _) => const EcoAddressesScreen()),
          // Kalai Construction and enquiries for every business
          GoRoute(path: 'quotation', builder: (_, _) => const QuotationFormScreen()),
          GoRoute(path: 'enquiries', builder: (_, _) => const MyEnquiriesScreen()),
          GoRoute(
            path: 'enquiry/new',
            builder: (_, state) => EnquiryFormScreen(business: Business.parse(state.uri.queryParameters['business'])),
          ),
          GoRoute(path: 'enquiry/:id', builder: (_, state) => MyEnquiryScreen(id: state.pathParameters['id']!)),
        ],
      ),
      GoRoute(
        path: '/owner',
        builder: (_, _) => const OwnerShell(),
        routes: [
          GoRoute(path: 'booking/:id', builder: (_, state) => OwnerBookingScreen(bookingId: state.pathParameters['id']!)),
          GoRoute(path: 'store/order/:id', builder: (_, state) => OwnerEcoOrderScreen(orderId: state.pathParameters['id']!)),
          GoRoute(path: 'stock', builder: (_, _) => const EcoStockScreen()),
          GoRoute(path: 'enquiry/:id', builder: (_, state) => OwnerEnquiryScreen(id: state.pathParameters['id']!)),
          GoRoute(path: 'live', builder: (_, _) => const LiveTab()),
          GoRoute(path: 'fleet', builder: (_, _) => const FleetTab()),
          GoRoute(path: 'customers', builder: (_, _) => const CustomersScreen()),
          GoRoute(path: 'reports', builder: (_, _) => const ReportsScreen()),
          GoRoute(path: 'settings', builder: (_, _) => const SettingsScreen()),
        ],
      ),
    ],
  );
});
