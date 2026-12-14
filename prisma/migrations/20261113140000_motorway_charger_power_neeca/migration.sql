-- Motorway charger power corrected, 13 November 2026.
--
-- Four M-2 service-area chargers were stored at 360 kW, a figure that came from a
-- driver's entry on SaraiCharge (mirrored by chargepk.com). Two independent sources
-- put them lower and agree with each other:
--   * NEECA's EV charging infrastructure register (National Energy Efficiency and
--     Conservation Authority, https://neeca.pk/neecafiles/EVCI_List.pdf, dated
--     10 November 2026), which records each site's registered capacity; and
--   * paknev.com, whose visits in August 2026 are marked "Verified by PakNEV".
--
--   Sial North         NEECA C-81 (Indigost Engineering) 240 kW; paknev.com 240 kW  -> 240
--   Chakri North       NEECA C-80 (Indigost Engineering) 240 kW; paknev.com 240 kW  -> 240
--   Kallar Kahar North NEECA C-75 (Nova Spire)           240 kW; paknev.com 240 kW  -> 240
--   Kallar Kahar South NEECA C-79 (Indigost Engineering) 240 kW site capacity;
--                      paknev.com 180 kW per gun (CCS2 and CHAdeMO)              -> CCS2 180
--
-- DATA ONLY. Guarded: a connector changes only while it still reads 360 kW, so an
-- operator's later edit is left alone. Evidence: data/stations.json.

UPDATE "Connector" SET "maxPowerKw" = 240
WHERE "id" IN ('rs-indigost-sial-service-area-north-m-2-c0', 'rs-indigost-chakri-service-area-north-m-2-c0', 'rs-nha-ev-network-kallar-kahar-service-area-north-m-2-c0')
  AND "maxPowerKw" = 360;

UPDATE "Connector" SET "maxPowerKw" = 180
WHERE "id" = 'rs-indigost-kallar-kahar-service-area-south-m-2-c0' AND "maxPowerKw" = 360;

UPDATE "Station"
SET "description" = replace("description", 'DC fast charging, up to 360 kW.', 'DC fast charging, up to 240 kW.')
      || chr(10) || chr(10)
      || 'Power corrected 13 November 2026: 240 kW, as registered with NEECA (EV charging infrastructure register, 10 November 2026, certificate C-'
      || CASE "id" WHEN 'rs-indigost-sial-service-area-north-m-2' THEN '81, Indigost Engineering'
                   WHEN 'rs-indigost-chakri-service-area-north-m-2' THEN '80, Indigost Engineering'
                   ELSE '75, Nova Spire' END
      || ') and found on paknev.com''s visit. The 360 kW previously shown came from a driver''s listing.',
    "updatedAt" = NOW()
WHERE "id" IN ('rs-indigost-sial-service-area-north-m-2', 'rs-indigost-chakri-service-area-north-m-2', 'rs-nha-ev-network-kallar-kahar-service-area-north-m-2')
  AND "description" LIKE 'DC fast charging, up to 360 kW.%';

UPDATE "Station"
SET "description" = replace("description", 'DC fast charging, up to 360 kW.', 'DC fast charging, up to 180 kW.')
      || chr(10) || chr(10)
      || 'Power corrected 13 November 2026: 180 kW per gun, as paknev.com found on its visit; NEECA registers the site at 240 kW in total (EV charging infrastructure register, 10 November 2026, certificate C-79, Indigost Engineering). The 360 kW previously shown came from a driver''s listing.',
    "updatedAt" = NOW()
WHERE "id" = 'rs-indigost-kallar-kahar-service-area-south-m-2'
  AND "description" LIKE 'DC fast charging, up to 360 kW.%';

-- The 9 November notes described 360 kW as the stored figure; reword them so they no
-- longer contradict the correction above.
UPDATE "Station"
SET "description" = replace(replace(replace("description",
      'Listings disagree on power: 360 kW is stored (chargepk.com, SaraiCharge), paknev.com lists 240 kW.',
      'Listings disagreed on power: chargepk.com and SaraiCharge list 360 kW, paknev.com 240 kW.'),
      'so it is taken to be the same charger; the stored 360 kW is kept until confirmed.',
      'so it is taken to be the same charger.'),
      'the stored CCS2 figure of 360 kW follows chargepk.com and SaraiCharge.',
      'chargepk.com and SaraiCharge list the CCS2 guns at 360 kW.')
WHERE "id" IN ('rs-indigost-sial-service-area-north-m-2', 'rs-indigost-chakri-service-area-north-m-2', 'rs-nha-ev-network-kallar-kahar-service-area-north-m-2', 'rs-indigost-kallar-kahar-service-area-south-m-2');
