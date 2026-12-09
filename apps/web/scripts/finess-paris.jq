# Cuts the FINESS+ structures file (one document, about 540 MB) into one site (EGE) per line,
# keeping those that have an address in Paris (INSEE codes 751xx). The script of the build
# decides the rest: open, category on the map, address of use 03. A line keeps every field
# of the site, and gets one more: statutJuridiqueEj, the legal status of the entity (PMEJ)
# that runs it, "" when the entity gives none. It tells a hospital from a clinic.
#
#   gunzip --stdout finess.json.gz | jq --compact-output --from-file finess-paris.jq > finess.ndjson
.pmej[]
| ((.informationsGeneralesPMEJ.statutJuridique // "") | tostring) as $status
| (.ege // [])[]
| select(any((.adresse // []) | (if type == "array" then . else [.] end)[]; (.cogCommune // "") | tostring | startswith("751")))
| . + { statutJuridiqueEj: $status }
