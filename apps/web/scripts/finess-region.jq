# Cuts the FINESS+ structures file (one document, about 540 MB) into one site (EGE) per line,
# keeping those that have an address in Île-de-France: a district of Paris (INSEE codes
# 751xx) or a commune of Seine-et-Marne (77), the Yvelines (78), the Essonne (91), the
# Hauts-de-Seine (92), Seine-Saint-Denis (93), the Val-de-Marne (94) or the Val-d'Oise (95).
# The script of the build decides the rest: open, category on the map, address of use 03,
# a commune it knows. A line keeps every field of the site, and gets one more:
# statutJuridiqueEj, the legal status of the entity (PMEJ) that runs it, "" when the entity
# gives none. It tells a hospital from a clinic.
#
#   gunzip --stdout finess.json.gz | jq --compact-output --from-file finess-region.jq > finess.ndjson
.pmej[]
| ((.informationsGeneralesPMEJ.statutJuridique // "") | tostring) as $status
| (.ege // [])[]
| select(any((.adresse // []) | (if type == "array" then . else [.] end)[]; (.cogCommune // "") | tostring | test("^(751|7[78]|9[1-5])")))
| . + { statutJuridiqueEj: $status }
