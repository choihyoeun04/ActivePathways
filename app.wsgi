import sys
sys.path.insert(0, '/var/www/activePathwaysWeb')

activate_this = '/u/mabdellateef/activepathways_web/bin/activate_this.py'

with open(activate_this) as file_:
    exec(file.read(), dict(__file__ = activate_this))

from app import app as application