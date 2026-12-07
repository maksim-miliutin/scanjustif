# Cuts the FINESS+ structures file (one document, about 540 MB) into one site (EGE) per line,
# keeping those that have an address in Paris (INSEE codes 751xx). The script of the build
# decides the rest: open, category on the map, address of use 03. A line is never changed.
#
#   gunzip --stdout finess.json.gz | jq --compact-output --from-file finess-paris.jq > finess.ndjson
.pmej[].ege[]
| select(any((.adresse // []) | (if type == "array" then . else [.] end)[]; (.cogCommune // "") | tostring | startswith("751")))
