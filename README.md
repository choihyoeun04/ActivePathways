# ActivePathways-Web

This web application integrates **ActivePathways (R)** with **Cytoscape.js (JavaScript)** to visualize pathway enrichment networks.

---
# Access ActivePathwaysWeb
If you do not want to run the site locally, you can simply access it at : https://beta.activedriverdb.org/

# To Run Locally

## 1. Requirements

Before running this project, make sure you have:
- **Python 3.8+** installed  
- **R** installed on your system  

---

## 2. Set the Rscript Path

In the `app.py` file, update the `rscript_path` variable to match the location of your Rscript executable.

For example:

**On Windows:**
```rscript_path = r"C:\Program Files\R\R-4.5.1\bin\Rscript.exe"```

**On macOS/Linux:**
```rscript_path = "/usr/local/bin/Rscript"```

---

## 3. Quick Start
  ### 1. Clone the Repository
      git clone https://github.com/reimandlab/ActivePathways-Web.git
      cd ActivePathways-Web

  ### 2. Create and Activate a Virtual Environment
  
  **On Windows (PowerShell):**
  
    python -m venv <name of your venv>
    <name of your venv>\Scripts\Activate
    
  **On macOS/Linux:**
    
    python3 -m venv <name of your venv>
    source <name of your venv>/bin/activate

  ### 3. Install Dependencies
    pip install -r requirements.txt

  ### 4. Run the App
    flask run

  Now, you can open your browser and go to:
  http://127.0.0.1:5000, or whichever development server is displayed in the terminal.



