import re

from pypdf import PdfReader


class CVParseError(Exception):
    pass


def extract_pdf_text(file) -> str:
    """Extract text from an uploaded PDF. Leaves the file pointer at 0 so it can still be saved."""
    try:
        file.seek(0)
        reader = PdfReader(file)
        if reader.is_encrypted:
            reader.decrypt("")
        text = "\n".join((page.extract_text() or "") for page in reader.pages)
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
