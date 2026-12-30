import 'package:flutter_test/flutter_test.dart';
import 'package:kalai_core/kalai_core.dart';
import 'package:kalai_driver/app/app.dart';
import 'package:kalai_driver/features/duty/location_queue.dart';

LocationPoint _p(int second, {double lat = 11.0, double lng = 76.9}) =>
    LocationPoint(lat: lat, lng: lng, at: DateTime.utc(2026, 12, 28, 10, 0, second), accuracy: 8, speedKmh: 40);

void main() {
  group('location queue', () {
    test('keeps readings in order and drops duplicates', () {
      final q = LocationQueue();
      expect(q.add(_p(1)), isTrue);
      expect(q.add(_p(1)), isFalse); // same time
      expect(q.add(_p(0)), isFalse); // older
      expect(q.add(_p(2)), isTrue);
      expect(q.length, 2);
    });

    test('rejects impossible positions', () {
      final q = LocationQueue();
      expect(q.add(_p(1, lat: 0, lng: 0)), isFalse);
      expect(q.add(_p(2, lat: 95)), isFalse);
      expect(q.isEmpty, isTrue);
    });

    test('sends at most 60 per batch and removes only what was sent', () {
      final q = LocationQueue();
      for (var i = 0; i < 59; i++) {
        q.add(_p(i));
      }
      q.add(LocationPoint(lat: 11, lng: 76.9, at: DateTime.utc(2026, 12, 28, 10, 1, 30)));
      q.add(LocationPoint(lat: 11, lng: 76.9, at: DateTime.utc(2026, 12, 28, 10, 1, 31)));
      final batch = q.nextBatch();
      expect(batch.length, 60);
      q.add(LocationPoint(lat: 11, lng: 76.9, at: DateTime.utc(2026, 12, 28, 10, 2))); // arrives while sending
      q.removeBatch(batch);
      expect(q.length, 2);
    });

    test('drops readings the server would refuse as too old', () {
      final q = LocationQueue()..add(_p(1));
      q.prune(now: DateTime.utc(2026, 12, 28, 23));
      expect(q.isEmpty, isTrue);
    });

    test('caps the queue when offline for long', () {
      final q = LocationQueue(capacity: 3);
      for (var i = 0; i < 5; i++) {
        q.add(_p(i));
      }
      expect(q.length, 3);
      expect(q.points.first.at.second, 2);
    });

    test('survives a restart', () {
      final q = LocationQueue()
        ..add(_p(1))
        ..add(_p(2));
      final restored = LocationQueue()..decode(q.encode());
      expect(restored.length, 2);
      expect(restored.points.last.toJson()['speed'], 40.0);
      expect(restored.points.last.toJson()['at'], '2026-12-28T10:00:02.000Z');
    });

    test('a damaged saved queue is discarded', () {
      expect((LocationQueue()..decode('{not json')).isEmpty, isTrue);
    });
  });

  group('driver-only access', () {
    Account account(AppRole role) => Account(profile: const Profile(id: 'u', fullName: 'D', isActive: true), role: role);

    test('drivers reach their home', () {
      expect(decideDriverRedirect(account: AsyncData(account(AppRole.driver)), location: '/login'), '/home');
      expect(decideDriverRedirect(account: AsyncData(account(AppRole.driver)), location: '/home/trip/1'), isNull);
    });

    test('customers and the owner are refused', () {
      expect(decideDriverRedirect(account: AsyncData(account(AppRole.customer)), location: '/home'), '/not-driver');
      expect(decideDriverRedirect(account: AsyncData(account(AppRole.superAdmin)), location: '/home'), '/not-driver');
    });

    test('signed out sees only the landing and sign-in pages', () {
      expect(decideDriverRedirect(account: const AsyncData(null), location: '/home'), '/welcome');
      expect(decideDriverRedirect(account: const AsyncData(null), location: '/'), '/welcome');
      expect(decideDriverRedirect(account: const AsyncData(null), location: '/welcome'), isNull);
      expect(decideDriverRedirect(account: const AsyncData(null), location: '/login'), isNull);
    });
  });
}
