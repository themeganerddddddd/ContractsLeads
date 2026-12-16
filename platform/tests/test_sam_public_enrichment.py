import pytest
from scripts.sam_public_enrichment import extract_public_profile, listed_website

UEI = "ABC123DEF456"


def payload(flag="N", uei=UEI):
    return {"entityData": [{
        "entityRegistration": {"ueiSAM": uei, "noPublicDisplayFlag": flag},
        "coreData": {"entityInformation": {"entityURL":"example.com"}},
        "pointsOfContact": {"governmentBusinessPOC": {
            "firstName":"Example", "lastName":"Contact", "title":"Contracts",
            "email":"restricted@example.com", "usPhone":"5551234567",
            "addressLine1":"Not retained"
        }}
    }]}


def test_exact_public_entity_and_no_restricted_fields():
    result = extract_public_profile(payload(), UEI)
    assert result["website"] == "https://example.com"
    assert result["name"] == "Example Contact"
    assert result["source_url"] == f"https://sam.gov/entity/{UEI}/coreData"
    assert set(result) == {"public_display", "website", "name", "title", "source_url"}


def test_optout_wrong_uei_and_missing_public_flag_are_not_published():
    assert extract_public_profile(payload("Y"), UEI) == {"public_display":False}
    assert extract_public_profile(payload(None), UEI) == {"public_display":False}
    assert extract_public_profile(payload("N","ABC123DEF457"), UEI) == {"public_display":False}


@pytest.mark.parametrize("value", ["javascript:alert(1)", "https://user:pass@example.com", "https://127.0.0.1", "https://example.com:1234", "bad site.com"])
def test_website_validation(value):
    assert listed_website(value) is None


def test_batch_matches_only_exact_requested_public_uei():
    first = payload()["entityData"][0]
    second = payload("Y","ABC123DEF457")["entityData"][0]
    batch = {"entityData":[first,second]}
    assert extract_public_profile(batch,UEI)["name"] == "Example Contact"
    assert extract_public_profile(batch,"ABC123DEF457") == {"public_display":False}
    assert extract_public_profile(batch,"ABC123DEF458") == {"public_display":False}
