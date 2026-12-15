// src/data/stationPhotos.ts
//
// Default photos for stations, by slug. The files are in public/images/stations/.
//
// toStation (src/lib/db/serialize.ts) uses these when a station's own photos
// column is empty, so a fresh clone or an older local database shows them
// after a pull, with nothing to import. Photos set on the station itself,
// through the admin photo manager or the portal, always win.

export const stationPhotos: Record<string, string[]> = {
  'a-charge-bhera-service-area-north-m-2': [
    '/images/stations/a-charge-bhera-service-area-north-m-2-1.jpg',
  ],
  'a-charge-metro-thokar-niaz-baig-lahore': [
    '/images/stations/a-charge-metro-thokar-niaz-baig-lahore-1.jpg',
  ],
  'abdul-hakim-toll-plaza-charger-m-4': [
    '/images/stations/abdul-hakim-toll-plaza-charger-m-4-1.jpg',
  ],
  'al-madina-cng-nooriabad-m-9': [
    '/images/stations/al-madina-cng-nooriabad-m-9-1.jpg',
    '/images/stations/al-madina-cng-nooriabad-m-9-2.jpg',
  ],
  'ali-baba-cng-nooriabad-m-9': [
    '/images/stations/ali-baba-cng-nooriabad-m-9-1.jpg',
  ],
  'aramco-expo-centre-johar-town-lahore': [
    '/images/stations/aramco-expo-centre-johar-town-lahore-1.jpg',
    '/images/stations/aramco-expo-centre-johar-town-lahore-2.jpg',
  ],
  'aramco-g-6-4-islamabad': [
    '/images/stations/aramco-g-6-4-islamabad-1.jpg',
  ],
  'attock-petroleum-blue-area-islamabad': [
    '/images/stations/attock-petroleum-blue-area-islamabad-1.jpg',
  ],
  'attock-petroleum-jhanda-chichi-rawalpindi': [
    '/images/stations/attock-petroleum-jhanda-chichi-rawalpindi-1.jpg',
    '/images/stations/attock-petroleum-jhanda-chichi-rawalpindi-2.jpg',
  ],
  'attock-petroleum-rashakai-service-area-south-m-1': [
    '/images/stations/attock-petroleum-rashakai-service-area-south-m-1-1.jpg',
  ],
  'aziz-light-and-solar-ev-charging-khairpur': [
    '/images/stations/aziz-light-and-solar-ev-charging-khairpur-1.jpg',
    '/images/stations/aziz-light-and-solar-ev-charging-khairpur-2.jpg',
    '/images/stations/aziz-light-and-solar-ev-charging-khairpur-3.jpg',
  ],
  'balakot-ev-hub': [
    '/images/stations/balakot-ev-hub-1.jpg',
  ],
  'basilico-by-sara-gulberg-lahore': [
    '/images/stations/basilico-by-sara-gulberg-lahore-1.jpg',
    '/images/stations/basilico-by-sara-gulberg-lahore-2.jpg',
  ],
  'basilico-by-sara-lake-city-lahore': [
    '/images/stations/basilico-by-sara-lake-city-lahore-1.jpg',
    '/images/stations/basilico-by-sara-lake-city-lahore-2.jpg',
  ],
  'byd-pine-avenue-lahore': [
    '/images/stations/byd-pine-avenue-lahore-1.jpg',
    '/images/stations/byd-pine-avenue-lahore-2.jpg',
    '/images/stations/byd-pine-avenue-lahore-3.jpg',
  ],
  'caltex-ev-charger-site-karachi': [
    '/images/stations/caltex-ev-charger-site-karachi-1.jpg',
    '/images/stations/caltex-ev-charger-site-karachi-2.jpg',
  ],
  'caltex-model-colony-karachi': [
    '/images/stations/caltex-model-colony-karachi-1.jpg',
    '/images/stations/caltex-model-colony-karachi-2.jpg',
  ],
  'cedarwood-hotel-shogran': [
    '/images/stations/cedarwood-hotel-shogran-1.jpg',
  ],
  'chan-ev-bhera-interchange': [
    '/images/stations/chan-ev-bhera-interchange-1.jpg',
    '/images/stations/chan-ev-bhera-interchange-2.jpg',
  ],
  'changan-auto-rahim-yar-khan': [
    '/images/stations/changan-auto-rahim-yar-khan-1.jpg',
    '/images/stations/changan-auto-rahim-yar-khan-2.jpg',
  ],
  'cita-chargers-mall-of-faisalabad': [
    '/images/stations/cita-chargers-mall-of-faisalabad-1.jpg',
  ],
  'civic-ev-charging-station-faisalabad': [
    '/images/stations/civic-ev-charging-station-faisalabad-1.jpg',
    '/images/stations/civic-ev-charging-station-faisalabad-2.jpg',
    '/images/stations/civic-ev-charging-station-faisalabad-3.jpg',
  ],
  'dongfeng-x-chawla-green-motors-gulberg-lahore': [
    '/images/stations/dongfeng-x-chawla-green-motors-gulberg-lahore-1.jpg',
    '/images/stations/dongfeng-x-chawla-green-motors-gulberg-lahore-2.jpg',
  ],
  'doubletree-by-hilton-nathia-gali': [
    '/images/stations/doubletree-by-hilton-nathia-gali-1.jpg',
    '/images/stations/doubletree-by-hilton-nathia-gali-2.jpg',
  ],
  'euro-express-18-lahore': [
    '/images/stations/euro-express-18-lahore-1.jpg',
    '/images/stations/euro-express-18-lahore-2.jpg',
  ],
  'ev-charging-peshawar-cantt': [
    '/images/stations/ev-charging-peshawar-cantt-1.jpg',
    '/images/stations/ev-charging-peshawar-cantt-2.jpg',
  ],
  'ev-charging-pindi-bhattian-interchange': [
    '/images/stations/ev-charging-pindi-bhattian-interchange-1.jpg',
    '/images/stations/ev-charging-pindi-bhattian-interchange-2.jpg',
  ],
  'evx-centaurus-mall-basement-1-islamabad': [
    '/images/stations/evx-centaurus-mall-basement-1-islamabad-1.jpg',
  ],
  'evx-musiari-link-road-murree': [
    '/images/stations/evx-musiari-link-road-murree-1.jpg',
  ],
  'fossil-petrol-pump-jhamke-sheikhupura': [
    '/images/stations/fossil-petrol-pump-jhamke-sheikhupura-1.jpg',
  ],
  'gmsa-ev-charging-shell-canal-expressway-faisalabad': [
    '/images/stations/gmsa-ev-charging-shell-canal-expressway-faisalabad-1.jpg',
  ],
  'go-green-avenue-centaurus-mall-basement-2-islamabad': [
    '/images/stations/go-green-avenue-centaurus-mall-basement-2-islamabad-1.jpg',
  ],
  'go-green-avenue-giga-mall-rawalpindi': [
    '/images/stations/go-green-avenue-giga-mall-rawalpindi-1.jpg',
    '/images/stations/go-green-avenue-giga-mall-rawalpindi-2.jpg',
  ],
  'go-green-avenue-gulberg-lahore': [
    '/images/stations/go-green-avenue-gulberg-lahore-1.jpg',
    '/images/stations/go-green-avenue-gulberg-lahore-2.jpg',
  ],
  'go-green-avenue-hascol-dha-phase-2-lahore': [
    '/images/stations/go-green-avenue-hascol-dha-phase-2-lahore-1.jpg',
    '/images/stations/go-green-avenue-hascol-dha-phase-2-lahore-2.jpg',
    '/images/stations/go-green-avenue-hascol-dha-phase-2-lahore-3.jpg',
  ],
  'go-green-avenue-i-9-3-islamabad': [
    '/images/stations/go-green-avenue-i-9-3-islamabad-1.jpg',
    '/images/stations/go-green-avenue-i-9-3-islamabad-2.jpg',
  ],
  'go-green-avenue-packages-mall-lahore': [
    '/images/stations/go-green-avenue-packages-mall-lahore-1.jpg',
    '/images/stations/go-green-avenue-packages-mall-lahore-2.jpg',
  ],
  'go-libra-autos-civil-lines-karachi': [
    '/images/stations/go-libra-autos-civil-lines-karachi-1.jpg',
    '/images/stations/go-libra-autos-civil-lines-karachi-2.jpg',
    '/images/stations/go-libra-autos-civil-lines-karachi-3.jpg',
  ],
  'green-filling-station-mandi-bahauddin': [
    '/images/stations/green-filling-station-mandi-bahauddin-1.jpg',
    '/images/stations/green-filling-station-mandi-bahauddin-2.jpg',
  ],
  'gwm-dealership-sukkur': [
    '/images/stations/gwm-dealership-sukkur-1.jpg',
  ],
  'harro-rest-area-north-m-1': [
    '/images/stations/harro-rest-area-north-m-1-1.jpg',
    '/images/stations/harro-rest-area-north-m-1-2.jpg',
    '/images/stations/harro-rest-area-north-m-1-3.jpg',
  ],
  'harro-rest-area-south-m-1': [
    '/images/stations/harro-rest-area-south-m-1-1.jpg',
    '/images/stations/harro-rest-area-south-m-1-2.jpg',
    '/images/stations/harro-rest-area-south-m-1-3.jpg',
  ],
  'haval-flagship-motors-landhi-karachi': [
    '/images/stations/haval-flagship-motors-landhi-karachi-1.jpg',
    '/images/stations/haval-flagship-motors-landhi-karachi-2.jpg',
  ],
  'haval-gwm-society-khalid-bin-waleed-road-karachi': [
    '/images/stations/haval-gwm-society-khalid-bin-waleed-road-karachi-1.jpg',
    '/images/stations/haval-gwm-society-khalid-bin-waleed-road-karachi-2.jpg',
  ],
  'hotel-elites-regency-nathia-gali': [
    '/images/stations/hotel-elites-regency-nathia-gali-1.jpg',
  ],
  'hubco-green-alpine-hotel-nathia-gali': [
    '/images/stations/hubco-green-alpine-hotel-nathia-gali-1.jpg',
  ],
  'hubco-green-attock-f-11-markaz-islamabad': [
    '/images/stations/hubco-green-attock-f-11-markaz-islamabad-1.jpg',
  ],
  'hubco-green-hakla-rest-area-north-m-1': [
    '/images/stations/hubco-green-hakla-rest-area-north-m-1-1.jpg',
    '/images/stations/hubco-green-hakla-rest-area-north-m-1-2.jpg',
  ],
  'hubco-green-hakla-rest-area-south-m-1': [
    '/images/stations/hubco-green-hakla-rest-area-south-m-1-1.jpg',
    '/images/stations/hubco-green-hakla-rest-area-south-m-1-2.jpg',
  ],
  'hubco-green-metro-safari-karachi': [
    '/images/stations/hubco-green-metro-safari-karachi-1.jpg',
  ],
  'hubco-green-multan-service-area-north-m-5': [
    '/images/stations/hubco-green-multan-service-area-north-m-5-1.jpg',
  ],
  'hubco-green-painsra-service-area-north-m-4': [
    '/images/stations/hubco-green-painsra-service-area-north-m-4-1.jpg',
    '/images/stations/hubco-green-painsra-service-area-north-m-4-2.jpg',
    '/images/stations/hubco-green-painsra-service-area-north-m-4-3.jpg',
  ],
  'hubco-green-painsra-service-area-south-m-4': [
    '/images/stations/hubco-green-painsra-service-area-south-m-4-1.jpg',
    '/images/stations/hubco-green-painsra-service-area-south-m-4-2.jpg',
  ],
  'hubco-green-pso-magic-river-m-2-lahore': [
    '/images/stations/hubco-green-pso-magic-river-m-2-lahore-1.jpg',
  ],
  'hubco-green-pso-marwat-i-8-markaz-islamabad': [
    '/images/stations/hubco-green-pso-marwat-i-8-markaz-islamabad-1.jpg',
    '/images/stations/hubco-green-pso-marwat-i-8-markaz-islamabad-2.jpg',
  ],
  'hubco-green-pso-new-ali-moro': [
    '/images/stations/hubco-green-pso-new-ali-moro-1.jpg',
    '/images/stations/hubco-green-pso-new-ali-moro-2.jpg',
    '/images/stations/hubco-green-pso-new-ali-moro-3.jpg',
  ],
  'hubco-green-pso-q-star-karachi': [
    '/images/stations/hubco-green-pso-q-star-karachi-1.jpg',
  ],
  'hubco-green-total-parco-mm-alam-road-lahore': [
    '/images/stations/hubco-green-total-parco-mm-alam-road-lahore-1.jpg',
  ],
  'hubco-green-total-parco-river-crossing-wazirabad': [
    '/images/stations/hubco-green-total-parco-river-crossing-wazirabad-1.jpg',
  ],
  'hubco-green-zahir-pir-service-area-north-m-5': [
    '/images/stations/hubco-green-zahir-pir-service-area-north-m-5-1.jpg',
  ],
  'hubco-green-zahir-pir-service-area-south-m-5': [
    '/images/stations/hubco-green-zahir-pir-service-area-south-m-5-1.jpg',
  ],
  'hubco-green-zeta-mall-islamabad': [
    '/images/stations/hubco-green-zeta-mall-islamabad-1.jpg',
  ],
  'hyundai-gujrat': [
    '/images/stations/hyundai-gujrat-1.jpg',
    '/images/stations/hyundai-gujrat-2.jpg',
    '/images/stations/hyundai-gujrat-3.jpg',
  ],
  'indigost-chakri-service-area-north-m-2': [
    '/images/stations/indigost-chakri-service-area-north-m-2-1.jpg',
    '/images/stations/indigost-chakri-service-area-north-m-2-2.jpg',
    '/images/stations/indigost-chakri-service-area-north-m-2-3.jpg',
  ],
  'indigost-kallar-kahar-service-area-south-m-2': [
    '/images/stations/indigost-kallar-kahar-service-area-south-m-2-1.jpg',
    '/images/stations/indigost-kallar-kahar-service-area-south-m-2-2.jpg',
    '/images/stations/indigost-kallar-kahar-service-area-south-m-2-3.jpg',
  ],
  'indigost-sial-service-area-north-m-2': [
    '/images/stations/indigost-sial-service-area-north-m-2-1.jpg',
    '/images/stations/indigost-sial-service-area-north-m-2-2.jpg',
    '/images/stations/indigost-sial-service-area-north-m-2-3.jpg',
  ],
  'inverex-charging-station-shahrah-e-faisal-karachi': [
    '/images/stations/inverex-charging-station-shahrah-e-faisal-karachi-1.jpg',
    '/images/stations/inverex-charging-station-shahrah-e-faisal-karachi-2.jpg',
  ],
  'inverex-ev-faisal-town-lahore': [
    '/images/stations/inverex-ev-faisal-town-lahore-1.jpg',
  ],
  'iqra-ev-charging-station-sahiwal': [
    '/images/stations/iqra-ev-charging-station-sahiwal-1.jpg',
    '/images/stations/iqra-ev-charging-station-sahiwal-2.jpg',
  ],
  'jac-sialkot-city-motors': [
    '/images/stations/jac-sialkot-city-motors-1.jpg',
  ],
  'khan-g-ev-station-attock': [
    '/images/stations/khan-g-ev-station-attock-1.jpg',
    '/images/stations/khan-g-ev-station-attock-2.jpg',
  ],
  'landmark-iii-tower-h-13-islamabad': [
    '/images/stations/landmark-iii-tower-h-13-islamabad-1.jpg',
  ],
  'luxus-hotel-naran': [
    '/images/stations/luxus-hotel-naran-1.jpg',
    '/images/stations/luxus-hotel-naran-2.jpg',
    '/images/stations/luxus-hotel-naran-3.jpg',
  ],
  'malik-85-ev-charging-muzaffargarh': [
    '/images/stations/malik-85-ev-charging-muzaffargarh-1.jpg',
  ],
  'mall-viii-mumtaz-city': [
    '/images/stations/mall-viii-mumtaz-city-1.jpg',
  ],
  'nha-ev-network-kallar-kahar-service-area-north-m-2': [
    '/images/stations/nha-ev-network-kallar-kahar-service-area-north-m-2-1.jpg',
    '/images/stations/nha-ev-network-kallar-kahar-service-area-north-m-2-2.jpg',
    '/images/stations/nha-ev-network-kallar-kahar-service-area-north-m-2-3.jpg',
  ],
  'okla-west-evs-pia-housing-lahore': [
    '/images/stations/okla-west-evs-pia-housing-lahore-1.jpg',
  ],
  'oto-kashtkar-traders-kahna-lahore': [
    '/images/stations/oto-kashtkar-traders-kahna-lahore-1.jpg',
  ],
  'plug-point-sial-service-area-south-m-2': [
    '/images/stations/plug-point-sial-service-area-south-m-2-1.jpg',
  ],
  'premier-inn-grand-gulberg-lahore': [
    '/images/stations/premier-inn-grand-gulberg-lahore-1.jpg',
  ],
  'pso-bahria-filling-station-bahria-town-lahore': [
    '/images/stations/pso-bahria-filling-station-bahria-town-lahore-1.jpg',
  ],
  'pso-bhera-service-area-north-m-2': [
    '/images/stations/pso-bhera-service-area-north-m-2-1.jpg',
  ],
  'pso-bhera-service-area-south-m-2': [
    '/images/stations/pso-bhera-service-area-south-m-2-1.jpg',
    '/images/stations/pso-bhera-service-area-south-m-2-2.jpg',
    '/images/stations/pso-bhera-service-area-south-m-2-3.jpg',
  ],
  'pso-dha-multan': [
    '/images/stations/pso-dha-multan-1.jpg',
    '/images/stations/pso-dha-multan-2.jpg',
  ],
  'pso-gas-centre-2-ev-charge-hub-peshawar': [
    '/images/stations/pso-gas-centre-2-ev-charge-hub-peshawar-1.jpg',
    '/images/stations/pso-gas-centre-2-ev-charge-hub-peshawar-2.jpg',
    '/images/stations/pso-gas-centre-2-ev-charge-hub-peshawar-3.jpg',
  ],
  'pso-girja-chowk-lahore': [
    '/images/stations/pso-girja-chowk-lahore-1.jpg',
  ],
  'pso-khursheed-akbar-sambrial': [
    '/images/stations/pso-khursheed-akbar-sambrial-1.jpg',
    '/images/stations/pso-khursheed-akbar-sambrial-2.jpg',
  ],
  'pso-neon-filling-station-g-13-1-islamabad': [
    '/images/stations/pso-neon-filling-station-g-13-1-islamabad-1.jpg',
    '/images/stations/pso-neon-filling-station-g-13-1-islamabad-2.jpg',
  ],
  'pso-pak-filling-station-damthal-narowal': [
    '/images/stations/pso-pak-filling-station-damthal-narowal-1.jpg',
  ],
  'pso-rehmat-petroleum-faisalabad': [
    '/images/stations/pso-rehmat-petroleum-faisalabad-1.jpg',
    '/images/stations/pso-rehmat-petroleum-faisalabad-2.jpg',
    '/images/stations/pso-rehmat-petroleum-faisalabad-3.jpg',
  ],
  'pso-vehari-road-apex-multan': [
    '/images/stations/pso-vehari-road-apex-multan-1.jpg',
  ],
  'punjab-filling-station-satiana-road-faisalabad': [
    '/images/stations/punjab-filling-station-satiana-road-faisalabad-1.jpg',
    '/images/stations/punjab-filling-station-satiana-road-faisalabad-2.jpg',
  ],
  'shakir-petroleum-service-depalpur': [
    '/images/stations/shakir-petroleum-service-depalpur-1.jpg',
  ],
  'shell-al-hamra-town-lahore': [
    '/images/stations/shell-al-hamra-town-lahore-1.jpg',
  ],
  'shell-amanat-hassan-zahid-khurrianwala': [
    '/images/stations/shell-amanat-hassan-zahid-khurrianwala-1.jpg',
  ],
  'shell-recharge-askari-iv-karachi': [
    '/images/stations/shell-recharge-askari-iv-karachi-1.jpg',
  ],
  'shell-recharge-bhatta-chowk-lahore': [
    '/images/stations/shell-recharge-bhatta-chowk-lahore-1.jpg',
  ],
  'shell-recharge-creek-vista-dha-phase-8-karachi': [
    '/images/stations/shell-recharge-creek-vista-dha-phase-8-karachi-1.jpg',
  ],
  'shell-recharge-dha-phase-5-karachi': [
    '/images/stations/shell-recharge-dha-phase-5-karachi-1.jpg',
    '/images/stations/shell-recharge-dha-phase-5-karachi-2.jpg',
    '/images/stations/shell-recharge-dha-phase-5-karachi-3.jpg',
  ],
  'shell-recharge-hamsafar-ii-multan': [
    '/images/stations/shell-recharge-hamsafar-ii-multan-1.jpg',
    '/images/stations/shell-recharge-hamsafar-ii-multan-2.jpg',
    '/images/stations/shell-recharge-hamsafar-ii-multan-3.jpg',
  ],
  'shell-recharge-karachi-toll-plaza-m-9': [
    '/images/stations/shell-recharge-karachi-toll-plaza-m-9-1.jpg',
    '/images/stations/shell-recharge-karachi-toll-plaza-m-9-2.jpg',
    '/images/stations/shell-recharge-karachi-toll-plaza-m-9-3.jpg',
  ],
  'shell-recharge-shami-road-lahore': [
    '/images/stations/shell-recharge-shami-road-lahore-1.jpg',
    '/images/stations/shell-recharge-shami-road-lahore-2.jpg',
    '/images/stations/shell-recharge-shami-road-lahore-3.jpg',
  ],
  'skyline-tower-sargodha': [
    '/images/stations/skyline-tower-sargodha-1.jpg',
    '/images/stations/skyline-tower-sargodha-2.jpg',
    '/images/stations/skyline-tower-sargodha-3.jpg',
  ],
  'smart-solar-johar-town-lahore': [
    '/images/stations/smart-solar-johar-town-lahore-1.jpg',
  ],
  'sona-chandi-ev-charging-bahawalpur': [
    '/images/stations/sona-chandi-ev-charging-bahawalpur-1.jpg',
  ],
  'star-filling-station-dadu': [
    '/images/stations/star-filling-station-dadu-1.jpg',
  ],
  'sunny-star-filling-station-gujranwala': [
    '/images/stations/sunny-star-filling-station-gujranwala-1.jpg',
    '/images/stations/sunny-star-filling-station-gujranwala-2.jpg',
  ],
  'suzuki-gujar-khan-motors': [
    '/images/stations/suzuki-gujar-khan-motors-1.jpg',
  ],
  'tesla-industries-i-10-3-islamabad': [
    '/images/stations/tesla-industries-i-10-3-islamabad-1.jpg',
  ],
  'tesla-mumtaz-city': [
    '/images/stations/tesla-mumtaz-city-1.jpg',
  ],
  'thal-ev-chowk-azam-layyah': [
    '/images/stations/thal-ev-chowk-azam-layyah-1.jpg',
  ],
  'total-parco-al-quraish-sahianwala': [
    '/images/stations/total-parco-al-quraish-sahianwala-1.jpg',
  ],
  'total-redclay-filling-station-multan': [
    '/images/stations/total-redclay-filling-station-multan-1.jpg',
    '/images/stations/total-redclay-filling-station-multan-2.jpg',
  ],
  'vital-canal-filling-station-lahore': [
    '/images/stations/vital-canal-filling-station-lahore-1.jpg',
    '/images/stations/vital-canal-filling-station-lahore-2.jpg',
  ],
}
