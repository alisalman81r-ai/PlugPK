-- Karachi recheck, 9 November 2026: corrections to three researched stations and
-- six stations added.
--
-- DATA ONLY: no table or column changes.
--
-- Each station was compared field by field across paknev.com (calls, August-October
-- 2026), chargepk.com, SaraiCharge, Open Charge Map, Shell Pakistan's own list of its
-- Karachi chargers and OpenStreetMap. SaraiCharge re-publishes Open Charge Map and
-- chargepk.com listings, so it counts as a separate source only for entries a driver
-- added or confirmed. Evidence per field: data/stations.json.
--
-- Guards: an UPDATE changes a value only while it is still the one found wrong;
-- connectors are inserted only for a station that exists; the new stations are
-- inserted only into a database that already holds the catalogue (a fresh one gets
-- them from data/db-export/). ON CONFLICT DO NOTHING throughout.

UPDATE "Connector" SET "ports" = 2, "availablePorts" = 2 WHERE "id" = 'rs-go-libra-autos-civil-lines-karachi-c0' AND "ports" = 1;
UPDATE "Station" SET "description" = "description" || chr(10) || chr(10) || 'Rechecked 9 November 2026: two CCS2 guns on the 160 kW unit (paknev.com, checked by phone on 13 August 2026). Open Charge Map’s “1” counts charging units, not guns.', "updatedAt" = NOW() WHERE "id" = 'rs-go-libra-autos-civil-lines-karachi' AND position('Rechecked 9 November 2026' in "description") = 0;
DO $mig$
BEGIN
  IF EXISTS (SELECT 1 FROM "Station" WHERE "id" = 'rs-shell-recharge-askari-iv-karachi') THEN
    INSERT INTO "Connector" ("id", "stationId", "type", "maxPowerKw", "ports", "availablePorts", "status", "compatibleVehicles")
    VALUES ('rs-shell-recharge-askari-iv-karachi-c1', 'rs-shell-recharge-askari-iv-karachi', 'CHAdeMO', 50, 1, 1, 'available', '[]')
    ON CONFLICT DO NOTHING;
  END IF;
END
$mig$;
UPDATE "Station" SET "description" = "description" || chr(10) || chr(10) || 'Rechecked 9 November 2026: paknev.com, checked by phone on 13 August 2026, lists a 50 kW CHAdeMO plug alongside the CCS2 one; it is shown on that basis (chargepk.com lists CCS2 only). Shell Pakistan lists the site as one of its 50 kW Shell Recharge rapid chargers in Karachi.', "updatedAt" = NOW() WHERE "id" = 'rs-shell-recharge-askari-iv-karachi' AND position('Rechecked 9 November 2026' in "description") = 0;
UPDATE "Station" SET "description" = "description" || chr(10) || chr(10) || 'Rechecked 9 November 2026: listings disagree on power. chargepk.com lists 150 kW (SaraiCharge repeats it); paknev.com, checked by phone on 21 August 2026, lists two 50 kW CCS2 guns at what it calls “Bilal Caltex Petroleum” on the Karachi–Hyderabad Motorway, with the number 0335 3366688. The stored 150 kW is kept until one is confirmed.', "updatedAt" = NOW() WHERE "id" = 'rs-bilal-petroleum-ev-charger-karachi' AND position('Rechecked 9 November 2026' in "description") = 0;
DO $mig$
BEGIN
  IF EXISTS (SELECT 1 FROM "Car" LIMIT 1) THEN
    INSERT INTO "Station" ("id", "slug", "name", "description", "street", "area", "city", "province", "country", "lat", "lng", "status", "venueType", "network", "phone", "website", "amenities", "operatingHours", "photos", "isVerified", "updatedAt")
    VALUES
      ('rs-hubco-green-pso-q-star-karachi', 'hubco-green-pso-q-star-karachi', 'HUBCO Green, PSO Q-Star', 'DC fast charging, up to 60 kW. Plugs: CCS2. At the PSO Q-Star forecourt on Main Korangi Road, opposite the CSD store. paknev.com lists two 60 kW guns, open 24 hours, Rs 120/kWh; chargepk.com lists the same power and price (with a PSO store, car wash and tyre shop on site), and SaraiCharge marks it verified. No phone number is published. The pin marks the charging site. Nothing reports this charger’s live status.', 'Main Korangi Road, opposite CSD', 'DHA Phase 1, Karachi Cantonment', 'Karachi', 'Sindh', 'Pakistan', 24.8529938, 67.0527259, 'unknown', 'standalone', 'HUBCO Green', NULL, 'https://hubcogreen.com/', '[{"type":"shopping","available":true,"note":"Within 150 m on OpenStreetMap: CSD, CSD (Canteen store department)"},{"type":"restaurant","available":true,"note":"Within 150 m on OpenStreetMap: FIRE & ICE(Grill & Bar), CSD Food Court"},{"type":"cafe","available":true,"note":"Within 150 m on OpenStreetMap: Turkish Mud Coffee, Cafe Yana"},{"type":"parking","available":true,"note":"Within 150 m on OpenStreetMap"}]', '{"is24Hours":true,"sunday":{"open":"00:00","close":"23:59","isClosed":false},"monday":{"open":"00:00","close":"23:59","isClosed":false},"tuesday":{"open":"00:00","close":"23:59","isClosed":false},"wednesday":{"open":"00:00","close":"23:59","isClosed":false},"thursday":{"open":"00:00","close":"23:59","isClosed":false},"friday":{"open":"00:00","close":"23:59","isClosed":false},"saturday":{"open":"00:00","close":"23:59","isClosed":false}}', '[]', false, NOW()),
      ('rs-haval-gwm-society-khalid-bin-waleed-road-karachi', 'haval-gwm-society-khalid-bin-waleed-road-karachi', 'Haval (GWM) Society, Khalid Bin Waleed Road', 'DC charging, 40 kW. Plugs: CCS2. At the Haval (GWM) dealership, Plot 154-A & 154-D, Block 2, PECHS, on Khalid Bin Waleed Road. paknev.com, checked by phone on 26 October 2026, lists one 40 kW gun, open 9am–6pm and closed on Sundays, Rs 125/kWh; chargepk.com lists the same power and also gives 0326 8331713. The pin follows chargepk.com, which sits on Khalid Bin Waleed Road; paknev.com’s pin is about 260 m away. Nothing reports this charger’s live status.', 'Plot 154-A & 154-D, Khalid Bin Waleed Road', 'Block 2, PECHS', 'Karachi', 'Sindh', 'Pakistan', 24.872838, 67.0556083, 'unknown', 'dealership', 'GWM', '03268334894', NULL, '[{"type":"washroom","available":true,"note":"Listed on chargepk.com"}]', '{"is24Hours":false,"sunday":{"open":"00:00","close":"00:00","isClosed":true},"monday":{"open":"09:00","close":"18:00","isClosed":false},"tuesday":{"open":"09:00","close":"18:00","isClosed":false},"wednesday":{"open":"09:00","close":"18:00","isClosed":false},"thursday":{"open":"09:00","close":"18:00","isClosed":false},"friday":{"open":"09:00","close":"18:00","isClosed":false},"saturday":{"open":"09:00","close":"18:00","isClosed":false}}', '[]', false, NOW()),
      ('rs-haval-flagship-motors-landhi-karachi', 'haval-flagship-motors-landhi-karachi', 'Haval Flagship Motors, Landhi', 'DC charging, 30 kW. Plugs: CCS2. At Haval Flagship Motors, Plot 3, Sector 27, on Main Korangi Road in Landhi. Listed on chargepk.com (operator given as Go Green) and added by a driver on SaraiCharge, where one driver has confirmed it working; checked 9 November 2026. The pin marks the dealership. Nothing reports this charger’s live status.', 'Plot 3, Sector 27, Main Korangi Road', 'Landhi', 'Karachi', 'Sindh', 'Pakistan', 24.8436694, 67.1472326, 'unknown', 'dealership', 'Go Green', '03002227819', NULL, '[{"type":"washroom","available":true,"note":"Listed on chargepk.com"}]', '{}', '[]', false, NOW()),
      ('rs-hubco-green-metro-safari-karachi', 'hubco-green-metro-safari-karachi', 'HUBCO Green, Metro Safari', 'DC charging, 30 kW. Plugs: CCS2. At the Metro store on Safari Road. Listed on Open Charge Map (as HUBCO Green, via SaraiCharge, which marks it verified) and chargepk.com, checked 9 November 2026. A driver has reported it offline on SaraiCharge (undated); check before you depend on it. The pin marks the charging site. Nothing reports this charger’s live status.', 'Safari Road, at the Metro store', 'Gulshan-e-Iqbal', 'Karachi', 'Sindh', 'Pakistan', 24.92148108534508, 67.10596330016212, 'unknown', 'other', 'HUBCO Green', NULL, 'https://hubcogreen.com/', '[{"type":"restaurant","available":true,"note":"Within 150 m on OpenStreetMap: Metro Cafe"},{"type":"parking","available":true,"note":"Within 150 m on OpenStreetMap"}]', '{}', '[]', false, NOW()),
      ('rs-ev-station-north-nazimabad-block-a-karachi', 'ev-station-north-nazimabad-block-a-karachi', 'EV Station, North Nazimabad Block A', 'DC fast charging, up to 120 kW. Plugs: CCS2. Near the KDA Apartments, Street 8, Block A, North Nazimabad. Listed on Open Charge Map (via SaraiCharge) and chargepk.com, checked 9 November 2026. A driver has reported it offline on SaraiCharge (undated); call before you go. The pin marks the charging site. Nothing reports this charger’s live status.', 'Street 8, KDA Apartments', 'Block A, North Nazimabad', 'Karachi', 'Sindh', 'Pakistan', 24.931918391936982, 67.03614599999885, 'unknown', 'other', '', '03126067480', NULL, '[{"type":"prayer","available":true,"note":"Within 150 m on OpenStreetMap: Allah Wali"},{"type":"cafe","available":true,"note":"Within 150 m on OpenStreetMap: Quetta are baba hotel and shahi biryani center"},{"type":"shopping","available":true,"note":"Within 150 m on OpenStreetMap: Convenience store"}]', '{}', '[]', false, NOW()),
      ('rs-ev-station-north-karachi-industrial-12-d', 'ev-station-north-karachi-industrial-12-d', 'EV Station, North Karachi Industrial Area 12-D', 'DC fast charging, up to 240 kW. Plugs: CCS2. In Sector 12-D, North Karachi Industrial Area. Listed on Open Charge Map (via SaraiCharge, where one driver has confirmed it working) and chargepk.com, checked 9 November 2026. It shares its listed number with the North Nazimabad Block A station. The pin marks the charging site. Nothing reports this charger’s live status.', 'Sector 12-D', 'North Karachi Industrial Area', 'Karachi', 'Sindh', 'Pakistan', 24.969863176372947, 67.08858602944659, 'unknown', 'other', '', '03126067480', NULL, '[]', '{}', '[]', false, NOW())
    ON CONFLICT DO NOTHING;
    INSERT INTO "Connector" ("id", "stationId", "type", "maxPowerKw", "ports", "availablePorts", "status", "compatibleVehicles")
    VALUES
      ('rs-hubco-green-pso-q-star-karachi-c0', 'rs-hubco-green-pso-q-star-karachi', 'CCS2', 60, 2, 2, 'available', '[]'),
      ('rs-haval-gwm-society-khalid-bin-waleed-road-karachi-c0', 'rs-haval-gwm-society-khalid-bin-waleed-road-karachi', 'CCS2', 40, 1, 1, 'available', '[]'),
      ('rs-haval-flagship-motors-landhi-karachi-c0', 'rs-haval-flagship-motors-landhi-karachi', 'CCS2', 30, 0, 0, 'available', '[]'),
      ('rs-hubco-green-metro-safari-karachi-c0', 'rs-hubco-green-metro-safari-karachi', 'CCS2', 30, 0, 0, 'available', '[]'),
      ('rs-ev-station-north-nazimabad-block-a-karachi-c0', 'rs-ev-station-north-nazimabad-block-a-karachi', 'CCS2', 120, 0, 0, 'available', '[]'),
      ('rs-ev-station-north-karachi-industrial-12-d-c0', 'rs-ev-station-north-karachi-industrial-12-d', 'CCS2', 240, 0, 0, 'available', '[]')
    ON CONFLICT DO NOTHING;
  END IF;
END
$mig$;
