# Alphabetically organized imports
import logging
from . import aun_load_image_pro_server as _aun_load_image_pro_server
from . import aun_lora_info_server as _aun_lora_info_server
from . import aun_lora_multi_setup_server as _aun_lora_multi_setup_server
from . import aun_vhs_audio_suffix as _aun_vhs_audio_suffix
from . import aun_widget_config_server as _aun_widget_config_server
from .AUNAddToPrompt import AUNAddToPrompt
from .AUNAddToPromptMulti import AUNAddToPromptMulti
from .AUNAny import AUNAny
from .AUNAnyIndexSwitch import AUNAnyIndexSwitch
from .AUNApplyPresetToNode import AUNApplyPresetToNode
from .AUNAudioInputOptions import AudioInputOptions
from .AUNBookmark import AUNBookmark
from .AUNBoolean import AUNBoolean
from .AUNCleanVRAM import AUNCleanVRAM
from .AUNCFG import AUNCFG
from .AUNCkptClipSkip import AUNCheckpointLoaderWithClipSkip
from .AUNCollapseConnectionsController import AUNCollapseConnectionsController
from .AUNEmptyLatent import AUNEmptyLatent
from .AUNExtractModelName import AUNExtractModelName
from .AUNExtractPowerLoras import AUNExtractPowerLoras
from .AUNExtractWidgetValue import AUNExtractWidgetValue
from .AUNFloat import AUNFloat
from .AUNModelNamePass import AUNModelNamePass
from .AUNModelShorten import AUNModelShorten
from .AUNLoraLoaderModelOnlyFromString import AUNLoraLoaderModelOnlyFromString
from .AUNLoRAsByPromptIndex import AUNLoRAsByPromptIndex
from .AUNGetActiveNodeTitle import AUNGetActiveNodeTitle
from .AUNGetConnectedNodeTitles import AUNGetConnectedNodeTitles
from .AUNGraphScraper import AUNGraphScraper
from .AUNH3Batch import AUNH3BatchSplit, AUNH3SplitVideoBatch
from .AUNImageLoadResize import AUNImageLoadResize
from .AUNImageLoaderPro import AUNImageLoaderPro
from .AUNImageResize import AUNImageResize
from .AUNImageSingleBatch3 import AUNImageSingleBatch3
from .AUNImageSliderComparer import AUNImageSliderComparer
from .AUNImg2Img import AUNImg2Img
from .AUNImgLoader import AUNImgLoader
from .AUNInputs import AUNInputs
from .AUNInputsBasic import AUNInputsBasic
from .AUNInputsBasicSwitch import AUNInputsBasicSwitch
from .AUNInputsDiffusers import AUNInputsDiffusers
from .AUNInputsDiffusersBasic import AUNInputsDiffusersBasic
from .AUNInputsDiffusersRefineBasic import AUNInputsDiffusersRefineBasic
from .AUNInputsHybrid import AUNInputsHybrid
from .AUNInputsMiniMaxH3Basic import AUNInputsMiniMaxH3Basic
from .AUNInputsRefine import AUNInputsRefine
from .AUNInputsRefineBasic import AUNInputsRefineBasic
from .AUNInputsWan22Basic import AUNInputsWan22Basic
from .AUNKSamplerPlusV2 import AUNKSamplerPlusV2
from .AUNKSamplerPlusv3 import AUNKSamplerPlusv3
from .AUNKSamplerPlusv4 import AUNKSamplerPlusv4
from .AUNKandinskyImageSR import AUNKandinskyImageSR
from .AUNKeywordFaceIDSettings import AUNKeywordFaceIDSettings
from .AUNKeywordPresetSelector import AUNKeywordPresetSelector
from .AUNLoraStackWithTriggers import AUNLoraStackWithTriggers
from .AUNLoraStackWithTriggersModelClip import AUNLoraStackWithTriggersModelClip
from .AUNManualAutoImageSwitch import AUNManualAutoImageSwitch
from .AUNManualAutoTextSwitch import AUNManualAutoTextSwitch
from .AUNMatchReplace import AUNMatchReplace
from .AUNMergeBundles import AUNMergeBundles
from .AUNMultiBypassIndex import AUNMultiBypassIndex
from .AUNMultiGroupUniversal import AUNMultiGroupUniversal
from .AUNMultiMuteIndex import AUNMultiMuteIndex
from .AUNMultiNegPrompt import AUNMultiNegPrompt
from .AUNMultiPromptCycler import AUNMultiPromptCycler
from .AUNMultiUniversal import AUNMultiUniversal
from .AUNNameCrop import AUNNameCrop
from .AUNNodeStateController import AUNNodeStateController
from .AUNPathFilename import AUNPathFilename
from .AUNPresetManager import AUNPresetManager
from .AUNPromptCycler import AUNPromptCycler
from .AUNPathFilenameV2 import AUNPathFilenameV2
from .AUNPathFilenameVideo import AUNPathFilenameVideo
from .AUNPathFilenameVideoV2 import AUNPathFilenameVideoV2
from .AUNPathFilenameVideoResolved import AUNPathFilenameVideoResolved
from .AUNFilenameResolverPreviewV2 import AUNFilenameResolverPreviewV2
from .AUNRandomAnySwitch import AUNRandomAnySwitch
from .AUNRandomIndexSwitch import AUNRandomIndexSwitch
from .AUNRandomLoraModelOnly import AUNRandomLoraModelOnly
from .AUNRandomLoraModelOnlyMulti import AUNRandomLoraModelOnlyMulti
from .AUNRandomModelBundleSwitch import AUNRandomModelBundleSwitch
from .AUNRandomNumber import AUNRandomNumber
from .AUNRandomTextIndexSwitch import AUNRandomTextIndexSwitch
from .AUNRandomTextIndexSwitchV2 import AUNRandomTextIndexSwitchV2
from .AUNRIFE import AUNRIFE
from .AUNScanAndShowWidgets import AUNScanAndShowWidgets
from .AUNSaveImage import AUNSaveImage
from .AUNSaveImageV2 import AUNSaveImageV2
from .AUNSaveVideo import AUNSaveVideo
from .AUNSaveVideoV2 import AUNSaveVideoV2
from .AUNSaveVideoV3 import AUNSaveVideoV3
from .AUNSetBypassByTitle import AUNSetBypassByTitle
from .AUNSetBypassStateGroup import AUNSetBypassStateGroup
from .AUNSetCollapseAndBypassStateAdvanced import AUNSetCollapseAndBypassStateAdvanced
from .AUNSetMuteByTitle import AUNSetMuteByTitle
from .AUNSetMuteStateGroup import AUNSetMuteStateGroup
from .AUNShowAnyMulti import AUNShowAnyMulti
from .AUNPassthroughAnyMulti import AUNPassthroughAnyMulti
from .AUNShowTextWithTitle import AUNShowTextWithTitle
from .AUNSingleLabelSwitch import AUNSingleLabelSwitch
from .AUNSplitBundle import AUNSplitBundle
from .AUNStringListBuilder import AUNStringListBuilder
from .AUNStringListIndex import AUNStringListIndex
from .AUNStrip import AUNStrip
from .AUNSwitchFloat import AUNSwitchFloat
from .AUNTextIndexSwitch import AUNTextIndexSwitch
from .AUNTextIndexSwitch3 import AUNTextIndexSwitch3
from .AUNTextIndexSwitch4 import AUNTextIndexSwitch4
from .AUNTextIndexSwitch5 import AUNTextIndexSwitch5
from .AUNTextIndexSwitch5Diffusers import AUNTextIndexSwitch5Diffusers
from .AUNImageTitleMultiPreview import AUNImageTitleMultiPreview
from .AUNTitleImagePreview import AUNTitleImagePreview
from .AUNWan22MoE import AUNWan22MoE
from .AUNWidgetConfig import AUNWidgetConfig
from .AUNWildcardAddToPrompt import AUNWildcardAddToPrompt
from .AUNWirelessBundle import AUNWirelessBundle
from .KSamplerInputs import KSamplerInputs
from .MainFolderManualName import MainFolderManualName
from .TextSwitch2InputWithTextOutput import TextSwitch2InputWithTextOutput


WEB_DIRECTORY = "./web"

NODE_CLASS_MAPPINGS = {
    "AudioInputOptions": AudioInputOptions,
    "AUNAddToPrompt": AUNAddToPrompt,
    "AUNAddToPromptMulti": AUNAddToPromptMulti,
    "AUNAny": AUNAny,
    "AUNAnyIndexSwitch": AUNAnyIndexSwitch,
    "AUNApplyPresetToNode": AUNApplyPresetToNode,
    "AUNBookmark": AUNBookmark,
    "AUNBoolean": AUNBoolean,
    "AUNCleanVRAM": AUNCleanVRAM,
    "AUNCFG": AUNCFG,
    "AUNCheckpointLoaderWithClipSkip": AUNCheckpointLoaderWithClipSkip,
    "AUNCollapseConnectionsController": AUNCollapseConnectionsController,
    "AUNEmptyLatent": AUNEmptyLatent,
    "AUNExtractModelName": AUNExtractModelName,
    "AUNExtractPowerLoras": AUNExtractPowerLoras,
    "AUNExtractWidgetValue": AUNExtractWidgetValue,
    "AUNFloat": AUNFloat,
    "AUNModelNamePass": AUNModelNamePass,
    "AUNModelShorten": AUNModelShorten,
    "AUNLoraLoaderModelOnlyFromString": AUNLoraLoaderModelOnlyFromString,
    "AUNLoRAsByPromptIndex": AUNLoRAsByPromptIndex,
    "AUNGetActiveNodeTitle": AUNGetActiveNodeTitle,
    "AUNGetConnectedNodeTitles": AUNGetConnectedNodeTitles,
    "AUNGraphScraper": AUNGraphScraper,
    "AUNH3BatchSplit": AUNH3BatchSplit,
    "AUNH3SplitVideoBatch": AUNH3SplitVideoBatch,
    "AUNImageLoadResize": AUNImageLoadResize,
    "AUNImageLoaderPro": AUNImageLoaderPro,
    "AUNImageResize": AUNImageResize,
    "AUNImageSingleBatch3": AUNImageSingleBatch3,
    "AUNImageSliderComparer": AUNImageSliderComparer,
    "AUNImg2Img": AUNImg2Img,
    "AUNImgLoader": AUNImgLoader,
    "AUNInputs": AUNInputs,
    "AUNInputsBasic": AUNInputsBasic,
    "AUNInputsBasicSwitch": AUNInputsBasicSwitch,
    "AUNInputsDiffusers": AUNInputsDiffusers,
    "AUNInputsDiffusersBasic": AUNInputsDiffusersBasic,
    "AUNInputsDiffusersRefineBasic": AUNInputsDiffusersRefineBasic,
    "AUNInputsHybrid": AUNInputsHybrid,
    "AUNInputsMiniMaxH3Basic": AUNInputsMiniMaxH3Basic,
    "AUNInputsRefine": AUNInputsRefine,
    "AUNInputsRefineBasic": AUNInputsRefineBasic,
    "AUNInputsWan22Basic": AUNInputsWan22Basic,
    "AUNKSamplerPlusV2": AUNKSamplerPlusV2,
    "AUNKSamplerPlusv3": AUNKSamplerPlusv3,
    "AUNKSamplerPlusv4": AUNKSamplerPlusv4,
    "AUNKandinskyImageSR": AUNKandinskyImageSR,
    "AUNKeywordFaceIDSettings": AUNKeywordFaceIDSettings,
    "AUNKeywordPresetSelector": AUNKeywordPresetSelector,
    "AUNLoraStackWithTriggers": AUNLoraStackWithTriggers,
    "AUNLoraStackWithTriggersModelClip": AUNLoraStackWithTriggersModelClip,
    "AUNManualAutoImageSwitch": AUNManualAutoImageSwitch,
    "AUNManualAutoTextSwitch": AUNManualAutoTextSwitch,
    "AUNMatchReplace": AUNMatchReplace,
    "AUNMergeBundles": AUNMergeBundles,
    "AUNMultiBypassIndex": AUNMultiBypassIndex,
    "AUNMultiGroupUniversal": AUNMultiGroupUniversal,
    "AUNMultiMuteIndex": AUNMultiMuteIndex,
    "AUNMultiNegPrompt": AUNMultiNegPrompt,
    "AUNMultiPromptCycler": AUNMultiPromptCycler,
    "AUNMultiUniversal": AUNMultiUniversal,
    "AUNNameCrop": AUNNameCrop,
    "AUNNodeStateController": AUNNodeStateController,
    "AUNPathFilename": AUNPathFilename,
    "AUNPresetManager": AUNPresetManager,
    "AUNPromptCycler": AUNPromptCycler,
    "AUNPathFilenameV2": AUNPathFilenameV2,
    "AUNPathFilenameVideo": AUNPathFilenameVideo,
    "AUNPathFilenameVideoV2": AUNPathFilenameVideoV2,
    "AUNPathFilenameVideoResolved": AUNPathFilenameVideoResolved,
    "AUNFilenameResolverPreviewV2": AUNFilenameResolverPreviewV2,
    "AUNRandomAnySwitch": AUNRandomAnySwitch,
    "AUNRandomIndexSwitch": AUNRandomIndexSwitch,
    "AUNRandomLoraModelOnly": AUNRandomLoraModelOnly,
    "AUNRandomLoraModelOnlyMulti": AUNRandomLoraModelOnlyMulti,
    "AUNRandomModelBundleSwitch": AUNRandomModelBundleSwitch,
    "AUNRandomNumber": AUNRandomNumber,
    "AUNRandomTextIndexSwitch": AUNRandomTextIndexSwitch,
    "AUNRandomTextIndexSwitchV2": AUNRandomTextIndexSwitchV2,
    "AUNRIFE": AUNRIFE,
    "AUNScanAndShowWidgets": AUNScanAndShowWidgets,
    "AUNSaveImage": AUNSaveImage,
    "AUNSaveImageV2": AUNSaveImageV2,
    "AUNSaveVideo": AUNSaveVideo,
    "AUNSaveVideoV2": AUNSaveVideoV2,
    "AUNSaveVideoV3": AUNSaveVideoV3,
    "AUNSetBypassByTitle": AUNSetBypassByTitle,
    "AUNSetBypassStateGroup": AUNSetBypassStateGroup,
    "AUNSetCollapseAndBypassStateAdvanced": AUNSetCollapseAndBypassStateAdvanced,
    "AUNSetMuteByTitle": AUNSetMuteByTitle,
    "AUNSetMuteStateGroup": AUNSetMuteStateGroup,
    "AUNShowAnyMulti": AUNShowAnyMulti,
    "AUNPassthroughAnyMulti": AUNPassthroughAnyMulti,
    "AUNShowTextWithTitle": AUNShowTextWithTitle,
    "AUNSingleLabelSwitch": AUNSingleLabelSwitch,
    "AUNSplitBundle": AUNSplitBundle,
    "AUNStringListBuilder": AUNStringListBuilder,
    "AUNStringListIndex": AUNStringListIndex,
    "AUNStrip": AUNStrip,
    "AUNSwitchFloat": AUNSwitchFloat,
    "AUNTextIndexSwitch": AUNTextIndexSwitch,
    "AUNTextIndexSwitch3": AUNTextIndexSwitch3,
    "AUNTextIndexSwitch4": AUNTextIndexSwitch4,
    "AUNTextIndexSwitch5": AUNTextIndexSwitch5,
    "AUNTextIndexSwitch5Diffusers": AUNTextIndexSwitch5Diffusers,
    "AUNImageTitleMultiPreview": AUNImageTitleMultiPreview,
    "AUNTitleImagePreview": AUNTitleImagePreview,
    "AUNWan22MoE": AUNWan22MoE,
    "AUNWidgetConfig": AUNWidgetConfig,
    "AUNWildcardAddToPrompt": AUNWildcardAddToPrompt,
    "AUNWirelessBundle": AUNWirelessBundle,
    "KSamplerInputs": KSamplerInputs,
    "MainFolderManualName": MainFolderManualName,
    "TextSwitch2InputWithTextOutput": TextSwitch2InputWithTextOutput,
}

NODE_DISPLAY_NAME_MAPPINGS = {
    "AudioInputOptions": "Audio Input Options",
    "AUNAddToPrompt": "Add-To-Prompt",
    "AUNAddToPromptMulti": "Add-To-Prompt (Multi)",
    "AUNAny": "Any",
    "AUNAnyIndexSwitch": "AUN Any Index Switch",
    "AUNApplyPresetToNode": "Apply Preset To Node",
    "AUNBookmark": "AUN Bookmark",
    "AUNBoolean": "Random Boolean",
    "AUNCleanVRAM": "AUN Clean VRAM",
    "AUNCFG": "CFG Selector",
    "AUNCheckpointLoaderWithClipSkip": "Ckpt Load With Clip Skip",
    "AUNCollapseConnectionsController": "Collapse Connections",
    "AUNEmptyLatent": "Empty Latent",
    "AUNExtractModelName": "Extract Model Name",
    "AUNExtractPowerLoras": "Extract Power LoRAs",
    "AUNExtractWidgetValue": "Extract Widget Value",
    "AUNFloat": "AUN Float",
    "AUNModelNamePass": "Model Name Pass",
    "AUNModelShorten": "Model Name Shorten",
    "AUNLoraLoaderModelOnlyFromString": "LoRA Loader Model Only (String)",
    "AUNLoRAsByPromptIndex": "LoRAs by Prompt Index",
    "AUNGetActiveNodeTitle": "Get Active Node Title",
    "AUNGetConnectedNodeTitles": "Get Connected Node Titles",
    "AUNH3BatchSplit": "MiniMax H3 Batch (Split Per Image)",
    "AUNH3SplitVideoBatch": "MiniMax H3 Split Video Batch",
    "AUNImageLoadResize": "Load & Resize Image",
    "AUNImageLoaderPro": "AUN Load Image Pro",
    "AUNImageResize": "Resize Image",
    "AUNImageSingleBatch3": "Load Image Single/Batch",
    "AUNImageSliderComparer": "AUN Image Slider Comparer",
    "AUNImg2Img": "Img2Img",
    "AUNImgLoader": "Image Loader",
    "AUNInputs": "Inputs",
    "AUNInputsBasic": "Inputs Basic",
    "AUNInputsBasicSwitch": "Inputs Basic + Prompt Switch",
    "AUNInputsDiffusers": "Inputs Diffusers",
    "AUNInputsDiffusersBasic": "Inputs Diffusers Basic",
    "AUNInputsDiffusersRefineBasic": "Inputs Diffusers Refine Basic",
    "AUNInputsHybrid": "Inputs Hybrid",
    "AUNInputsMiniMaxH3Basic": "AUN Inputs MiniMaxH3 Basic",
    "AUNInputsRefine": "Inputs Refine",
    "AUNInputsRefineBasic": "Inputs Refine Basic",
    "AUNInputsWan22Basic": "AUN Inputs Wan2.2 Basic",
    "AUNKSamplerPlusV2": "AUN KSampler PlusV2 (Deprecated)",
    "AUNKSamplerPlusv3": "AUN KSampler PlusV3",
    "AUNKSamplerPlusv4": "AUN KSampler 2-Model",
    "AUNKandinskyImageSR": "Kandinsky ImageSR",
    "AUNKeywordFaceIDSettings": "Keyword FaceID Settings",
    "AUNKeywordPresetSelector": "Keyword Preset Selector",
    "AUNLoraStackWithTriggers": "LoRA Stack With Triggers",
    "AUNLoraStackWithTriggersModelClip": "LoRA Stack With Triggers (Model+Clip)",
    "AUNManualAutoImageSwitch": "Manual/Auto Image Switch",
    "AUNManualAutoTextSwitch": "Manual/Auto Text Switch",
    "AUNMatchReplace": "AUN Match Replace",
    "AUNMergeBundles": "Merge Bundles",
    "AUNMultiBypassIndex": "Multi Bypass Index",
    "AUNMultiGroupUniversal": "AUN Group Controller",
    "AUNMultiMuteIndex": "Multi Mute Index",
    "AUNMultiNegPrompt": "Negative Prompt Selector",
    "AUNMultiPromptCycler": "AUN Multi Prompt Cycler",
    "AUNMultiUniversal": "AUN Node Controller",
    "AUNNameCrop": "Name Crop",
    "AUNNodeStateController": "Node State Controller",
    "AUNPathFilename": "Path Filename (Legacy)",
    "AUNPresetManager": "Preset Manager",
    "AUNPathFilenameV2": "Path Filename V2",
    "AUNPathFilenameVideo": "Path Filename Video (Legacy)",
    "AUNPathFilenameVideoV2": "Path Filename Video V2",
    "AUNPathFilenameVideoResolved": "Path Filename Resolved (Video)",
    "AUNPromptCycler": "AUN Prompt Cycler",
    "AUNFilenameResolverPreviewV2": "Filename Resolver V2",
    "AUNRandomAnySwitch": "Random Any Switch",
    "AUNRandomIndexSwitch": "Random/Select INT",
    "AUNRandomLoraModelOnly": "Random LoRA Model Loader (Compact)",
    "AUNRandomLoraModelOnlyMulti": "Random Multi-LoRA Model Loader",
    "AUNRandomModelBundleSwitch": "Model and Text Selector",
    "AUNRandomNumber": "Random Number",
    "AUNRandomTextIndexSwitch": "Random Text Index Switch",
    "AUNRandomTextIndexSwitchV2": "Random Text Index Switch V2",
    "AUNRIFE": "RIFE Frame Interpolation",
    "AUNScanAndShowWidgets": "Scan And Show Widgets",
    "AUNSaveImage": "Save Image (Deprecated)",
    "AUNSaveImageV2": "AUN Save Image V2",
    "AUNSaveVideo": "Save Video (Deprecated)",
    "AUNSaveVideoV2": "AUN Save Video V2 (Deprecated)",
    "AUNSaveVideoV3": "AUN Save Video V3",
    "AUNSetBypassStateGroup": "Group Bypasser (Multi)",
    "AUNSetBypassByTitle": "Bypass By Title",
    "AUNSetCollapseAndBypassStateAdvanced": "Node Collapser & Bypasser Advanced",
    "AUNSetMuteByTitle": "Mute By Title",
    "AUNSetMuteStateGroup": "Group Muter (Multi)",
    "AUNShowAnyMulti": "Show Any Multi",
    "AUNPassthroughAnyMulti": "Passthrough Any Multi",
    "AUNShowTextWithTitle": "Show Text With Title",
    "AUNSingleLabelSwitch": "Single Label Switch",
    "AUNSplitBundle": "Split Bundle",
    "AUNStringListBuilder": "String List Builder",
    "AUNStringListIndex": "String List Index",
    "AUNStrip": "Strip",
    "AUNSwitchFloat": "Switch Float",
    "AUNTextIndexSwitch": "Text Index Switch",
    "AUNTextIndexSwitch3": "Text Index Switch 3",
    "AUNTextIndexSwitch4": "Text Index Switch 4",
    "AUNTextIndexSwitch5": "Text Index Switch 5",
    "AUNTextIndexSwitch5Diffusers": "Text Index Switch 5 Diffusers",
    "AUNImageTitleMultiPreview": "AUN Image Title Multi Preview",
    "AUNTitleImagePreview": "Image Preview With Title",
    "AUNWan22MoE": "Wan2.2 MoE KSampler",
    "AUNWidgetConfig": "AUN Widget Config",
    "AUNWildcardAddToPrompt": "AUN Wildcard Add-To-Prompt",
    "AUNWirelessBundle": "Wireless Bundle",
    "KSamplerInputs": "KSampler Inputs",
    "MainFolderManualName": "Manual Name",
    "TextSwitch2InputWithTextOutput": "Text Switch 2 Input With Text Output",
}
__all__ = ["NODE_CLASS_MAPPINGS", "NODE_DISPLAY_NAME_MAPPINGS", "WEB_DIRECTORY"]
