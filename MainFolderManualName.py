from .aun_bundle_shared import BUNDLE


class MainFolderManualName:
    @classmethod
   
    def INPUT_TYPES(s):

        return {'required': {
                            'MainFolder': ('STRING', {'multiline': False, 'default': 'MainFolder',"forceInput": False, "tooltip": "The main folder for the output path."}),
                            'Filename': ('STRING', {'multiline': False, 'default': 'Filename',"forceInput": True, "tooltip": "The automatically generated filename."}),
                            'ManualName': ('STRING', {'multiline': False, 'default': 'Name',"forceInput": False, "tooltip": "A manually specified name to use instead of the automatic filename."}),
                            'name_mode': ("BOOLEAN", {"default": False, "label_on": "Manual", "label_off": "Auto", "tooltip": "Switch between 'Auto' (uses Filename) and 'Manual' (uses ManualName)."}),
                            },
                'optional': {
                            'set': ('STRING', {'default': '', 'tooltip': "Constant name. When non-empty, this node sets an OBVPM bundle constant readable by an OBVPM Unbundle (get) or KJ Get."}),
                            }}
               
    RETURN_TYPES = ('STRING', 'STRING', 'BOOLEAN', BUNDLE)
    RETURN_NAMES = ('MainFolder', 'Filename', 'Name Mode', 'bundle')
    FUNCTION = 'output'
    CATEGORY = 'AUN Nodes/File Management'
    DESCRIPTION = "Switch between a manual name and an automatic filename for the output path. Also returns the MainFolder, useful if you want to use the MainFolder in another node, and a boolean which can be used to switch other nodes. Set the 'set' widget to a constant name to expose all outputs as an OBVPM bundle constant."
    
    def output(self, MainFolder, Filename, ManualName, name_mode, set=""):            
    
        if name_mode == True:
            name = ManualName
        else:
            name = Filename
        bundle = {"MainFolder": MainFolder, "Filename": name, "name_mode": name_mode}
        return MainFolder, name, name_mode, bundle
    
NODE_CLASS_MAPPINGS = {
    "MainFolderManualName": MainFolderManualName,
}

NODE_DISPLAY_NAME_MAPPINGS = {

    "MainFolderManualName": "MainFolder ManualName",
}
