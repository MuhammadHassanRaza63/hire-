import re

from django.conf import settings
from pypdf import PdfReader


class CVParseError(Exception):
    pass


def extract_pdf_text(file) -> str:
    """Extract text from an uploaded PDF. Leaves the file pointer at 0 so it can still be saved."""
    try:
        file.seek(0)
        if file.read(5) != b"%PDF-":  # the extension alone proves nothing
            raise CVParseError("This file is not a PDF. Upload the CV as a PDF.")
        file.seek(0)
        reader = PdfReader(file)
        if reader.is_encrypted:
            reader.decrypt("")
        if len(reader.pages) > settings.CV_MAX_PAGES:
            raise CVParseError(f"The CV has more than {settings.CV_MAX_PAGES} pages. Upload a shorter CV.")
        text = "\n".join((page.extract_text() or "") for page in reader.pages)
    except CVParseError:
        raise
    except Exception as exc:
        raise CVParseError("This PDF could not be read. Upload a valid, unencrypted PDF.") from exc
    finally:
        try:
            file.seek(0)
        except Exception:
            pass

    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n{3,}", "\n\n", text).strip()
    if len(text) < 80:
        raise CVParseError(
            "No readable text found in this PDF. It may be a scanned image - upload a text-based PDF."
        )
    return text
