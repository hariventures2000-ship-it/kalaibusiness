import 'package:flutter_test/flutter_test.dart';
import 'package:kalai_core/kalai_core.dart';

void main() {
  test('one way pays the driver return and a two-way trip is two trips, as on the website', () {
    expect(TripType.oneWay.chargedKm(100), 200);
    expect(TripType.roundTrip.chargedKm(100), 200);
    expect(TripType.outstation.chargedKm(100), 200);
    expect(TripType.airport.chargedKm(40), 40);
    expect(TripType.localRental.chargedKm(80), 80);
    expect(TripType.multiDay.chargedKm(500), 500);
    expect(TripType.oneWay.chargedKm(null), isNull);
  });

  test('the breakdown explains the charged distance', () {
    expect(TripType.oneWay.chargedBreakdown(200), "100 km to the drop + 100 km for the driver's return");
    expect(TripType.roundTrip.chargedBreakdown(200), '100 km there + 100 km back');
    expect(TripType.airport.chargedBreakdown(40), isNull);
  });
}
