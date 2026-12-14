-- Hold back the 36 shared home chargers added by 20261127120000_station_sweep_2.
--
-- Each listing carried the owner's phone number and a map pin on their house.
-- They stay off plugpk until the team decides whether it may publish both
-- (data/research/station-sweep-2026-11-27.json, heldBack). Their photos are
-- removed from the repository in the same change.
--
-- DATA ONLY: no table or column changes. Deleting a station also deletes, by
-- the existing ON DELETE CASCADE foreign keys, its connectors and anything
-- members attached to it (reviews, fault reports, station requests, booking
-- settings, bookings). On a database that never had these rows it does nothing.
--
-- The two earlier migrations are left as they are: they have already run in
-- production, and on a fresh database this removes what they insert.

DELETE FROM "Station" WHERE "id" IN (
  'rs-home-charger-shared-abdullah-gardens-faisalabad',
  'rs-home-charger-shared-bahria-paradise-karachi',
  'rs-home-charger-shared-bahria-town-lahore',
  'rs-home-charger-shared-bahria-town-phase-5',
  'rs-home-charger-shared-bhurban-murree',
  'rs-home-charger-shared-buffer-zone-sector-15-a-5-karachi',
  'rs-home-charger-shared-civil-lines-sargodha',
  'rs-home-charger-shared-d-12-1',
  'rs-home-charger-shared-defence-vip-block-vehari',
  'rs-home-charger-shared-dha-phase-4-lahore',
  'rs-home-charger-shared-eagle-city-sargodha',
  'rs-home-charger-shared-executive-lodges-street-1a-bahria-town-phase-3',
  'rs-home-charger-shared-executive-lodges-street-7-bahria-town-phase-3',
  'rs-home-charger-shared-f-8-3',
  'rs-home-charger-shared-falcon-complex-new-malir-karachi',
  'rs-home-charger-shared-g-16-4',
  'rs-home-charger-shared-garden-town-lahore',
  'rs-home-charger-shared-islampura-jhelum',
  'rs-home-charger-shared-kda-scheme-1-karachi',
  'rs-home-charger-shared-kohistan-enclave-wah-cantt',
  'rs-home-charger-shared-lalazar-colony-karor-lal-esan',
  'rs-home-charger-shared-mangla-cantt',
  'rs-home-charger-shared-mpchs-block-b-b-17',
  'rs-home-charger-shared-multan-cantt',
  'rs-home-charger-shared-national-town-sargodha',
  'rs-home-charger-shared-peoples-colony-faisalabad',
  'rs-home-charger-shared-pia-housing-multan',
  'rs-home-charger-shared-punjab-cooperative-housing-society-lahore',
  'rs-home-charger-shared-raj-garh-lahore',
  'rs-home-charger-shared-saadi-town-block-5-karachi',
  'rs-home-charger-shared-sabzazar-lahore',
  'rs-home-charger-shared-shahbaz-block-mustafa-town-lahore',
  'rs-home-charger-shared-sialkot-cantt',
  'rs-home-charger-shared-tariq-colony-gujranwala',
  'rs-home-charger-shared-tech-society-lahore',
  'rs-home-charger-shared-wukal-colony-bahawalnagar'
);
