-- Map pins for the Honda dealers, which arrived with no location (0,0), so the
-- admin service form — which will not save a dealer without a pin inside
-- Pakistan — can review and approve them.
--
-- DATA ONLY. Each pin comes from the Google Maps link on Honda's own dealer page,
-- or, for Mardan, Sahiwal and Ittefaq (Sargodha), from a Google Maps listing whose
-- address matches Honda's; how each was found is in data/dealers.json. Honda
-- Creek is left unset: its link and address now show GWM Creek (Haval).
--
-- Fills a pin only where none is set (0,0), so a location an operator has
-- entered since is left as it is. The dealers stay 'pending'.

UPDATE "EVService" SET "lat" = 24.868022, "lng" = 67.085529 WHERE "id" = 'dealer-honda-shahrah-e-faisal-karachi' AND "lat" = 0 AND "lng" = 0;
UPDATE "EVService" SET "lat" = 24.831356, "lng" = 67.080817 WHERE "id" = 'dealer-honda-defence-karachi' AND "lat" = 0 AND "lng" = 0;
UPDATE "EVService" SET "lat" = 24.906688, "lng" = 67.015602 WHERE "id" = 'dealer-honda-site-karachi' AND "lat" = 0 AND "lng" = 0;
UPDATE "EVService" SET "lat" = 24.834339, "lng" = 67.101186 WHERE "id" = 'dealer-honda-south-karachi' AND "lat" = 0 AND "lng" = 0;
UPDATE "EVService" SET "lat" = 24.903467, "lng" = 67.113924 WHERE "id" = 'dealer-honda-drive-in-karachi' AND "lat" = 0 AND "lng" = 0;
UPDATE "EVService" SET "lat" = 24.864432, "lng" = 67.055992 WHERE "id" = 'dealer-honda-quaideen-karachi' AND "lat" = 0 AND "lng" = 0;
UPDATE "EVService" SET "lat" = 24.864283, "lng" = 67.294526 WHERE "id" = 'dealer-honda-port-qasim-karachi' AND "lat" = 0 AND "lng" = 0;
UPDATE "EVService" SET "lat" = 24.990326, "lng" = 67.133539 WHERE "id" = 'dealer-honda-khair-karachi' AND "lat" = 0 AND "lng" = 0;
UPDATE "EVService" SET "lat" = 24.927675, "lng" = 67.03507 WHERE "id" = 'dealer-honda-united-karachi' AND "lat" = 0 AND "lng" = 0;
UPDATE "EVService" SET "lat" = 25.42301, "lng" = 68.342576 WHERE "id" = 'dealer-honda-palace-hyderabad' AND "lat" = 0 AND "lng" = 0;
UPDATE "EVService" SET "lat" = 34.216682, "lng" = 73.243512 WHERE "id" = 'dealer-honda-abbott-abbottabad' AND "lat" = 0 AND "lng" = 0;
UPDATE "EVService" SET "lat" = 31.550352, "lng" = 74.3171 WHERE "id" = 'dealer-honda-fort-lahore' AND "lat" = 0 AND "lng" = 0;
UPDATE "EVService" SET "lat" = 31.493451, "lng" = 74.417787 WHERE "id" = 'dealer-honda-point-lahore' AND "lat" = 0 AND "lng" = 0;
UPDATE "EVService" SET "lat" = 31.460946, "lng" = 74.22241 WHERE "id" = 'dealer-honda-gateway-lahore' AND "lat" = 0 AND "lng" = 0;
UPDATE "EVService" SET "lat" = 31.459399, "lng" = 74.328799 WHERE "id" = 'dealer-honda-township-lahore' AND "lat" = 0 AND "lng" = 0;
UPDATE "EVService" SET "lat" = 31.384187, "lng" = 74.351986 WHERE "id" = 'dealer-honda-ring-road-lahore' AND "lat" = 0 AND "lng" = 0;
UPDATE "EVService" SET "lat" = 31.627713, "lng" = 74.223533 WHERE "id" = 'dealer-honda-lahore-lahore' AND "lat" = 0 AND "lng" = 0;
UPDATE "EVService" SET "lat" = 33.64814, "lng" = 73.03859 WHERE "id" = 'dealer-honda-classic-islamabad' AND "lat" = 0 AND "lng" = 0;
UPDATE "EVService" SET "lat" = 33.597468, "lng" = 73.139689 WHERE "id" = 'dealer-honda-avenue-islamabad' AND "lat" = 0 AND "lng" = 0;
UPDATE "EVService" SET "lat" = 32.969411, "lng" = 73.692559 WHERE "id" = 'dealer-honda-express-jhelum' AND "lat" = 0 AND "lng" = 0;
UPDATE "EVService" SET "lat" = 33.540133, "lng" = 73.118076 WHERE "id" = 'dealer-honda-downtown-rawalpindi' AND "lat" = 0 AND "lng" = 0;
UPDATE "EVService" SET "lat" = 30.191573, "lng" = 71.445299 WHERE "id" = 'dealer-honda-breeze-multan' AND "lat" = 0 AND "lng" = 0;
UPDATE "EVService" SET "lat" = 30.240648, "lng" = 71.537894 WHERE "id" = 'dealer-honda-multan-multan' AND "lat" = 0 AND "lng" = 0;
UPDATE "EVService" SET "lat" = 31.437617, "lng" = 73.131219 WHERE "id" = 'dealer-honda-faisalabad-faisalabad' AND "lat" = 0 AND "lng" = 0;
UPDATE "EVService" SET "lat" = 31.449264, "lng" = 73.078647 WHERE "id" = 'dealer-honda-chenab-faisalabad' AND "lat" = 0 AND "lng" = 0;
UPDATE "EVService" SET "lat" = 31.47796, "lng" = 73.221205 WHERE "id" = 'dealer-honda-lyallpur-faisalabad' AND "lat" = 0 AND "lng" = 0;
UPDATE "EVService" SET "lat" = 32.224142, "lng" = 74.169572 WHERE "id" = 'dealer-honda-gujranwala-gujranwala' AND "lat" = 0 AND "lng" = 0;
UPDATE "EVService" SET "lat" = 32.464363, "lng" = 74.511266 WHERE "id" = 'dealer-honda-falcon-sialkot' AND "lat" = 0 AND "lng" = 0;
UPDATE "EVService" SET "lat" = 33.144741, "lng" = 73.748413 WHERE "id" = 'dealer-honda-empire-mirpur-mirpur' AND "lat" = 0 AND "lng" = 0;
UPDATE "EVService" SET "lat" = 34.006384, "lng" = 71.507553 WHERE "id" = 'dealer-honda-north-peshawar' AND "lat" = 0 AND "lng" = 0;
UPDATE "EVService" SET "lat" = 30.061058, "lng" = 70.68426 WHERE "id" = 'dealer-honda-hisun-dera-ghazi-khan' AND "lat" = 0 AND "lng" = 0;
UPDATE "EVService" SET "lat" = 28.435905, "lng" = 70.233908 WHERE "id" = 'dealer-honda-rahim-yar-khan-rahim-yar-khan' AND "lat" = 0 AND "lng" = 0;
UPDATE "EVService" SET "lat" = 30.252748, "lng" = 66.972888 WHERE "id" = 'dealer-honda-carwan-quetta' AND "lat" = 0 AND "lng" = 0;
UPDATE "EVService" SET "lat" = 29.427768, "lng" = 71.649619 WHERE "id" = 'dealer-honda-bahawalpur-bahawalpur' AND "lat" = 0 AND "lng" = 0;
UPDATE "EVService" SET "lat" = 34.130365, "lng" = 72.024172 WHERE "id" = 'dealer-honda-mardan-mardan' AND "lat" = 0 AND "lng" = 0;
UPDATE "EVService" SET "lat" = 30.64027, "lng" = 73.079375 WHERE "id" = 'dealer-honda-sahiwal-sahiwal' AND "lat" = 0 AND "lng" = 0;
UPDATE "EVService" SET "lat" = 32.048783, "lng" = 72.732576 WHERE "id" = 'dealer-honda-ittefaq-sargodha' AND "lat" = 0 AND "lng" = 0;
