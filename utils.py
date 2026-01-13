import random
import string


def generate_sku(length: int = 8) -> str:
    """Generate a random SKU"""
    # Use uppercase letters and numbers
    characters = string.ascii_uppercase + string.digits
    sku = ''.join(random.choice(characters) for _ in range(length))
    return f"SKU-{sku}"
